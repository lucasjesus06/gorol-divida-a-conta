import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { accessRequests, outingParticipants, outings, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { normalizeOutingName, parseOutingIcon, parseOutingKind, type OutingIcon, type OutingKind, type OutingRole, type OutingStatus } from "@/domain/outing";
import { assertAdmin, assertParticipant, type Membership } from "@/domain/outing-access";
import { outingInvited } from "@/domain/notification";
import { normalizeParticipantInput } from "@/domain/participant";
import { isApprovedPerson } from "./access";
import { notify } from "./push";

export type OutingSummary = { id: string; name: string; kind: OutingKind; status: OutingStatus; role: OutingRole; icon: OutingIcon; createdAt: Date; closedAt: Date | null };
/** An outing in the lists, with how many people are in it. */
export type OutingListItem = OutingSummary & { peopleCount: number };

const outingColumns = {
  id: outings.id,
  name: outings.name,
  kind: outings.kind,
  status: outings.status,
  role: outingParticipants.role,
  iconEmoji: outings.iconEmoji,
  iconColor: outings.iconColor,
  iconShine: outings.iconShine,
  createdAt: outings.createdAt,
  closedAt: outings.closedAt,
};
type OutingRow = Omit<OutingSummary, "icon"> & { iconEmoji: OutingIcon["emoji"]; iconColor: OutingIcon["color"]; iconShine: boolean };

function toSummary({ iconEmoji, iconColor, iconShine, ...row }: OutingRow): OutingSummary {
  return { ...row, icon: { emoji: iconEmoji, color: iconColor, shine: iconShine } };
}

export type OutingDetail = {
  id: string;
  name: string;
  kind: OutingKind;
  status: OutingStatus;
  role: OutingRole;
  icon: OutingIcon;
  /** `phone`, `hasAccount`, `releasable` and `accountRequested` are only known to the owner, who manages the people. */
  participants: {
    id: string;
    personId: string;
    displayName: string;
    role: OutingRole;
    phone: string | null;
    joined: boolean;
    releasable: boolean;
    accountRequested: boolean;
    hasAccount: boolean;
    /** Someone with an account who was invited: waiting for the answer, or declined. Null for guests and for who is in. */
    invite: "pending" | "declined" | null;
  }[];
};

const inviteOf = (confirmedAt: Date | null, status: string | null) => (confirmedAt === null && (status === "pending" || status === "declined") ? status : null);

export async function createOuting(
  owner: { personId: string; displayName: string },
  input: { name: string; kind: string; icon?: { emoji?: unknown; color?: unknown; shine?: unknown } },
) {
  const name = normalizeOutingName(input.name);
  const kind = parseOutingKind(input.kind);
  const icon = parseOutingIcon(input.icon ?? {});
  if (!(await isApprovedPerson(owner.personId))) {
    throw new DomainError("account_not_approved", "Só quem tem conta aprovada cria rolês.");
  }
  return getDb().transaction(async (tx) => {
    const [outing] = await tx
      .insert(outings)
      .values({ name, kind, createdBy: owner.personId, iconEmoji: icon.emoji, iconColor: icon.color, iconShine: icon.shine })
      .returning({ id: outings.id });
    await tx
      .insert(outingParticipants)
      .values({ outingId: outing.id, personId: owner.personId, displayName: owner.displayName, role: "admin" });
    return outing.id;
  });
}

export async function listOutings(personId: string): Promise<OutingListItem[]> {
  const rows = await getDb()
    .select({
      ...outingColumns,
      peopleCount: sql<number>`(select count(*)::int from ${outingParticipants} as others where others.outing_id = ${outings.id} and others.confirmed_at is not null and others.left_at is null)`,
    })
    .from(outings)
    .innerJoin(outingParticipants, eq(outingParticipants.outingId, outings.id))
    .where(and(eq(outingParticipants.personId, personId), isNotNull(outingParticipants.confirmedAt), isNull(outingParticipants.leftAt)))
    .orderBy(desc(outings.createdAt));
  return rows.map(({ peopleCount, ...row }) => ({ ...toSummary(row), peopleCount: Number(peopleCount) }));
}

export async function findOuting(personId: string, outingId: string): Promise<OutingSummary> {
  const [row] = await getDb()
    .select(outingColumns)
    .from(outings)
    .innerJoin(outingParticipants, eq(outingParticipants.outingId, outings.id))
    .where(
      and(eq(outings.id, outingId), eq(outingParticipants.personId, personId), isNotNull(outingParticipants.confirmedAt), isNull(outingParticipants.leftAt)),
    );
  const membership: Membership = row ? { role: row.role, status: "active" } : null;
  assertParticipant(membership);
  return toSummary(row as OutingRow);
}

export async function getOuting(personId: string, outingId: string): Promise<OutingDetail> {
  const outing = await findOuting(personId, outingId);
  const participants = await getDb()
    .select({
      id: outingParticipants.id,
      personId: outingParticipants.personId,
      displayName: outingParticipants.displayName,
      role: outingParticipants.role,
      confirmedAt: outingParticipants.confirmedAt,
      inviteStatus: outingParticipants.inviteStatus,
    })
    .from(outingParticipants)
    .where(and(eq(outingParticipants.outingId, outingId), isNull(outingParticipants.leftAt)))
    .orderBy(asc(outingParticipants.joinedAt));

  if (outing.role !== "admin") {
    return { ...outing, participants: participants.map(({ confirmedAt, inviteStatus, ...participant }) => ({ ...participant, phone: null, joined: confirmedAt !== null, releasable: false, accountRequested: false, hasAccount: false, invite: inviteOf(confirmedAt, inviteStatus) })) };
  }

  const phones = await asService(() =>
    getDb()
      .select({ id: outingParticipants.id, phone: people.phone, accountApprovedAt: people.accountApprovedAt, userId: people.userId })
      .from(outingParticipants)
      .innerJoin(people, eq(people.id, outingParticipants.personId))
      .where(eq(outingParticipants.outingId, outingId)),
  );
  const contactByParticipant = new Map(phones.map((row) => [row.id, row]));
  const requestedAccounts = new Set(
    (
      await asService(() =>
        getDb()
          .select({ guestUserId: accessRequests.guestUserId })
          .from(accessRequests)
          .where(eq(accessRequests.status, "pending")),
      )
    ).map((row) => row.guestUserId),
  );
  return {
    ...outing,
    participants: participants.map(({ confirmedAt, inviteStatus, ...participant }) => {
      const contact = contactByParticipant.get(participant.id);
      const guestUserId = contact?.userId ?? null;
      return {
        ...participant,
        phone: contact?.phone ?? null,
        joined: confirmedAt !== null,
        accountRequested: guestUserId !== null && requestedAccounts.has(guestUserId),
        hasAccount: contact?.accountApprovedAt != null,
        invite: inviteOf(confirmedAt, inviteStatus),
        releasable: confirmedAt !== null && participant.role === "member" && contact?.accountApprovedAt == null,
      };
    }),
  };
}

export async function addParticipant(personId: string, outingId: string, input: { name: string; phone: string }) {
  const participant = normalizeParticipantInput(input);
  const outing = await findOuting(personId, outingId);
  assertAdmin({ role: outing.role, status: "active" });
  if (outing.status !== "active") {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }

  const invited = await asService(() =>
    getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: people.id, accountApprovedAt: people.accountApprovedAt })
        .from(people)
        .where(eq(people.phone, participant.phone))
        .for("update");
      const participantPersonId =
        existing?.id ??
        (
          await tx
            .insert(people)
            .values({ displayName: participant.displayName, phone: participant.phone })
            .returning({ id: people.id })
        )[0].id;
      const hasApprovedAccount = existing?.accountApprovedAt != null;

      const [alreadyIn] = await tx
        .select({ id: outingParticipants.id })
        .from(outingParticipants)
        .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, participantPersonId)));
      if (alreadyIn) {
        throw new DomainError("already_participant", "Este telefone já está no rolê.");
      }

      const [nameTaken] = await tx
        .select({ id: outingParticipants.id })
        .from(outingParticipants)
        .where(
          and(
            eq(outingParticipants.outingId, outingId),
            sql`lower(${outingParticipants.displayName}) = lower(${participant.displayName})`,
          ),
        );
      if (nameTaken) {
        throw new DomainError("participant_name_taken", "Já existe alguém com esse nome no rolê.");
      }

      // Someone with an account is invited, never put in: they accept (and then show their own name) or decline.
      await tx.insert(outingParticipants).values({
        outingId,
        personId: participantPersonId,
        displayName: participant.displayName,
        confirmedAt: null,
        inviteStatus: hasApprovedAccount ? "pending" : null,
      });
      return hasApprovedAccount ? participantPersonId : null;
    }),
  );
  if (invited) {
    const [owner] = await asService(() =>
      getDb().select({ name: outingParticipants.displayName }).from(outingParticipants).where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, personId))),
    );
    await notify(invited, outingInvited({ inviterName: owner?.name ?? "Alguém", outingName: outing.name }));
  }
}
