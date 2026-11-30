import "server-only";
import { and, count, desc, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { outingJoinAttempts, outingJoinLinks, outingJoinRequests, outingParticipants, outings, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { JOIN_ATTEMPT_WINDOW_MINUTES, assertJoinAttemptsAllowed, joinLinkExpiry } from "@/domain/join";
import { accountOutingName } from "@/domain/invite";
import { inviteAnswered } from "@/domain/notification";
import type { OutingIcon } from "@/domain/outing";
import { normalizeDisplayName } from "@/domain/person";
import { assertAdmin } from "@/domain/outing-access";
import { normalizePhone } from "@/domain/phone";
import { admitAccountHolder } from "./invites";
import { findOuting } from "./outings";
import { notifyOutingOwners } from "./push";
import { hashToken, newToken } from "./token";

const LINK_UNAVAILABLE = () => new DomainError("link_unavailable", "Este link não vale mais. Peça outro a quem organiza o rolê.");

async function adminOuting(personId: string, outingId: string) {
  const outing = await findOuting(personId, outingId);
  assertAdmin({ role: outing.role, status: "active" });
  return outing;
}

export async function createJoinLink(personId: string, outingId: string) {
  const outing = await adminOuting(personId, outingId);
  if (outing.status !== "active") {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }
  // The link only confirms who the owner already added: without anybody else there is nothing to share.
  const [others] = await asService(() =>
    getDb()
      .select({ total: count() })
      .from(outingParticipants)
      .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.role, "member"), isNull(outingParticipants.leftAt))),
  );
  if (!others || others.total === 0) {
    throw new DomainError("join_link_needs_people", "Adicione as pessoas do rolê antes de compartilhar o link.");
  }
  const token = newToken();
  await asService(() =>
    getDb().transaction(async (tx) => {
      await tx
        .update(outingJoinLinks)
        .set({ revokedAt: sql`now()` })
        .where(and(eq(outingJoinLinks.outingId, outingId), isNull(outingJoinLinks.revokedAt)));
      await tx
        .insert(outingJoinLinks)
        .values({ outingId, tokenHash: hashToken(token), createdBy: personId, expiresAt: joinLinkExpiry(new Date()) });
    }),
  );
  return token;
}

export async function revokeJoinLink(personId: string, outingId: string) {
  await adminOuting(personId, outingId);
  await asService(() =>
    getDb()
      .update(outingJoinLinks)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(outingJoinLinks.outingId, outingId), isNull(outingJoinLinks.revokedAt))),
  );
}

export async function getActiveJoinLink(personId: string, outingId: string) {
  await adminOuting(personId, outingId);
  const [link] = await asService(() =>
    getDb()
      .select({ expiresAt: outingJoinLinks.expiresAt })
      .from(outingJoinLinks)
      .where(and(eq(outingJoinLinks.outingId, outingId), isNull(outingJoinLinks.revokedAt), gt(outingJoinLinks.expiresAt, sql`now()`))),
  );
  return link ?? null;
}

async function findLink(token: string) {
  const [link] = await getDb()
    .select({ outingId: outingJoinLinks.outingId, outingName: outings.name, iconEmoji: outings.iconEmoji, iconColor: outings.iconColor, iconShine: outings.iconShine })
    .from(outingJoinLinks)
    .innerJoin(outings, eq(outings.id, outingJoinLinks.outingId))
    .where(
      and(
        eq(outingJoinLinks.tokenHash, hashToken(token)),
        isNull(outingJoinLinks.revokedAt),
        gt(outingJoinLinks.expiresAt, sql`now()`),
        eq(outings.status, "active"),
      ),
    );
  return link ?? null;
}

export type JoinPage = {
  outingId: string;
  outingName: string;
  icon: { emoji: OutingIcon["emoji"]; color: OutingIcon["color"]; shine: boolean };
  /** Names still to be claimed through the link: guests and account holders whose invite is waiting. */
  participants: { id: string; displayName: string }[];
  /** For someone logged in with an account: whether they are on this outing's list, and the name they will show. */
  viewer: { state: "invited" | "in" | "absent"; name: string } | null;
};

/** What the link shows: the outing and the names still free. A logged-in account holder is recognised by their account. */
export async function getJoinPage(token: string, viewerPersonId?: string): Promise<JoinPage | null> {
  return asService(async () => {
    const link = await findLink(token);
    if (!link) {
      return null;
    }
    const pending = await getDb()
      .select({ id: outingParticipants.id, displayName: outingParticipants.displayName })
      .from(outingParticipants)
      .where(
        and(
          eq(outingParticipants.outingId, link.outingId),
          isNull(outingParticipants.confirmedAt),
          isNull(outingParticipants.leftAt),
          sql`${outingParticipants.inviteStatus} is distinct from 'declined'`,
          sql`not exists (select 1 from outing_join_requests r where r.participant_id = ${outingParticipants.id} and r.status = 'pending')`,
        ),
      )
      .orderBy(outingParticipants.displayName);
    let viewer: JoinPage["viewer"] = null;
    if (viewerPersonId) {
      const [mine] = await getDb()
        .select({ confirmedAt: outingParticipants.confirmedAt, leftAt: outingParticipants.leftAt })
        .from(outingParticipants)
        .where(and(eq(outingParticipants.outingId, link.outingId), eq(outingParticipants.personId, viewerPersonId)));
      const [account] = await getDb().select({ displayName: people.displayName, nickname: people.nickname }).from(people).where(eq(people.id, viewerPersonId));
      const name = account ? accountOutingName(account) : "você";
      viewer = { state: !mine || mine.leftAt ? "absent" : mine.confirmedAt ? "in" : "invited", name };
    }
    return {
      outingId: link.outingId,
      outingName: link.outingName,
      icon: { emoji: link.iconEmoji, color: link.iconColor, shine: link.iconShine },
      participants: pending,
      viewer,
    };
  });
}

/** Someone logged in with an account opens the link: their place is found by the account, and the invite is accepted. */
export async function joinWithAccount(token: string, personId: string): Promise<{ outingId: string }> {
  const result = await asService(async () => {
    const link = await findLink(token);
    if (!link) throw LINK_UNAVAILABLE();
    const [mine] = await getDb()
      .select({ id: outingParticipants.id, confirmedAt: outingParticipants.confirmedAt, leftAt: outingParticipants.leftAt })
      .from(outingParticipants)
      .where(and(eq(outingParticipants.outingId, link.outingId), eq(outingParticipants.personId, personId)));
    if (!mine || mine.leftAt) {
      throw new DomainError("not_on_list", "Você não está na lista deste rolê. Peça a quem organiza para adicionar você.");
    }
    if (mine.confirmedAt) return { outingId: link.outingId, admitted: null };
    const admitted = await getDb().transaction((tx) => admitAccountHolder(tx, link.outingId, personId));
    return { outingId: link.outingId, admitted: { name: admitted.name, outingName: link.outingName } };
  });
  if (result.admitted) {
    await notifyOutingOwners(result.outingId, inviteAnswered({ name: result.admitted.name, accepted: true, outingId: result.outingId, outingName: result.admitted.outingName }));
  }
  return { outingId: result.outingId };
}

export type LinkConfirmation =
  /** The phone is of someone with an account: their place is taken and the invite accepted; to see the outing they log in. */
  | { kind: "account"; outingId: string }
  /** A guest: this session is now that person, in the outing; next they say how they want to be called. */
  | { kind: "guest"; outingId: string; name: string };

/**
 * Someone picks their name on the link and confirms the phone the owner typed. No approval: the phone is the check,
 * with the attempt limits, and the owner can still give the name back ("Liberar nome") if it was not that person.
 */
export async function confirmByLink(token: string, guestUserId: string, input: { participantId: string; phone: string }): Promise<LinkConfirmation> {
  const phone = normalizePhone(input.phone);
  const result = await asService(async () => {
    const link = await findLink(token);
    if (!link) {
      throw LINK_UNAVAILABLE();
    }

    const [target] = await getDb()
      .select({ id: outingParticipants.id, name: outingParticipants.displayName, personId: outingParticipants.personId, phone: people.phone, accountApprovedAt: people.accountApprovedAt })
      .from(outingParticipants)
      .innerJoin(people, eq(people.id, outingParticipants.personId))
      .where(
        and(
          eq(outingParticipants.id, input.participantId),
          eq(outingParticipants.outingId, link.outingId),
          isNull(outingParticipants.confirmedAt),
          isNull(outingParticipants.leftAt),
        ),
      );
    if (!target) {
      throw new DomainError("participant_unavailable", "Este nome não está mais disponível. Escolha outro ou fale com quem organiza o rolê.");
    }

    const since = sql`now() - make_interval(mins => ${JOIN_ATTEMPT_WINDOW_MINUTES})`;
    const failed = (extra: ReturnType<typeof eq>) =>
      getDb()
        .select({ total: count() })
        .from(outingJoinAttempts)
        .where(and(eq(outingJoinAttempts.succeeded, false), sql`${outingJoinAttempts.createdAt} > ${since}`, extra))
        .then(([row]) => row.total);
    assertJoinAttemptsAllowed({
      forParticipant: await failed(eq(outingJoinAttempts.participantId, target.id)),
      forOuting: await failed(eq(outingJoinAttempts.outingId, link.outingId)),
    });

    const matches = target.phone === phone;
    await getDb().insert(outingJoinAttempts).values({ outingId: link.outingId, participantId: target.id, succeeded: matches });
    if (!matches) {
      throw new DomainError("phone_mismatch", "O telefone não confere com o que quem organiza o rolê cadastrou.");
    }

    if (target.accountApprovedAt !== null) {
      // The phone is of someone with an account: their place is taken, but this browser session does not become the
      // account (that would open all their outings to whoever knows the phone). They log in to see the outing.
      const admitted = await getDb().transaction((tx) => admitAccountHolder(tx, link.outingId, target.personId));
      return { confirmation: { kind: "account", outingId: link.outingId } as LinkConfirmation, name: admitted.name, outingName: link.outingName };
    }

    await getDb().transaction(async (tx) => {
      const [linkedElsewhere] = await tx.select({ id: people.id }).from(people).where(eq(people.userId, guestUserId));
      if (linkedElsewhere && linkedElsewhere.id !== target.personId) {
        throw new DomainError("guest_linked_elsewhere", "Esta sessão já está ligada a outra pessoa. Abra o link em outro navegador ou fale com quem organiza.");
      }
      // A name given back by the owner may have had another session before: the new one takes its place.
      await tx.update(people).set({ userId: guestUserId }).where(eq(people.id, target.personId));
      await tx.update(outingParticipants).set({ confirmedAt: sql`now()` }).where(eq(outingParticipants.id, target.id));
    });
    return { confirmation: { kind: "guest", outingId: link.outingId, name: target.name } as LinkConfirmation, name: target.name, outingName: link.outingName };
  });
  await notifyOutingOwners(result.confirmation.outingId, inviteAnswered({ name: result.name, accepted: true, outingId: result.confirmation.outingId, outingName: result.outingName }));
  return result.confirmation;
}

/** A guest who just came in says how they want to be called in the outing; the name the owner typed comes filled in. */
export async function chooseOutingName(guestUserId: string, outingId: string, value: string): Promise<void> {
  const name = normalizeDisplayName(value);
  await asService(async () => {
    const [person] = await getDb().select({ id: people.id }).from(people).where(eq(people.userId, guestUserId));
    if (!person) throw new DomainError("outing_not_found", "Rolê não encontrado.");
    const [taken] = await getDb()
      .select({ id: outingParticipants.id })
      .from(outingParticipants)
      .where(and(eq(outingParticipants.outingId, outingId), ne(outingParticipants.personId, person.id), sql`lower(${outingParticipants.displayName}) = lower(${name})`));
    if (taken) throw new DomainError("participant_name_taken", "Já existe alguém com esse nome no rolê. Escolha outro.");
    const updated = await getDb()
      .update(outingParticipants)
      .set({ displayName: name })
      .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, person.id), isNotNull(outingParticipants.confirmedAt), isNull(outingParticipants.leftAt)))
      .returning({ id: outingParticipants.id });
    if (updated.length === 0) throw new DomainError("outing_not_found", "Rolê não encontrado.");
  });
}

export async function listJoinRequests(personId: string, outingId: string) {
  await adminOuting(personId, outingId);
  return asService(() =>
    getDb()
      .select({
        id: outingJoinRequests.id,
        name: outingParticipants.displayName,
        createdAt: outingJoinRequests.createdAt,
      })
      .from(outingJoinRequests)
      .innerJoin(outingParticipants, eq(outingParticipants.id, outingJoinRequests.participantId))
      .where(and(eq(outingJoinRequests.outingId, outingId), eq(outingJoinRequests.status, "pending")))
      .orderBy(desc(outingJoinRequests.createdAt)),
  );
}

/** Approves or refuses a request to join; returns the name the person has in the outing. */
export async function decideJoinRequest(personId: string, outingId: string, requestId: string, approve: boolean): Promise<{ name: string }> {
  await adminOuting(personId, outingId);
  return asService(() =>
    getDb().transaction(async (tx) => {
      const [request] = await tx
        .select({
          id: outingJoinRequests.id,
          participantId: outingJoinRequests.participantId,
          guestUserId: outingJoinRequests.guestUserId,
          name: outingParticipants.displayName,
        })
        .from(outingJoinRequests)
        .innerJoin(outingParticipants, eq(outingParticipants.id, outingJoinRequests.participantId))
        .where(
          and(
            eq(outingJoinRequests.id, requestId),
            eq(outingJoinRequests.outingId, outingId),
            eq(outingJoinRequests.status, "pending"),
          ),
        )
        .for("update");
      if (!request) {
        throw new DomainError("request_not_pending", "Este pedido já foi decidido.");
      }

      if (approve) {
        const [participant] = await tx
          .select({ personId: outingParticipants.personId, accountApprovedAt: people.accountApprovedAt })
          .from(outingParticipants)
          .innerJoin(people, eq(people.id, outingParticipants.personId))
          .where(eq(outingParticipants.id, request.participantId));
        if (participant.accountApprovedAt !== null) {
          throw new DomainError("person_has_account", "Esta pessoa tem conta e entra pelo próprio login.");
        }
        const [linkedElsewhere] = await tx
          .select({ id: people.id })
          .from(people)
          .where(eq(people.userId, request.guestUserId));
        if (linkedElsewhere && linkedElsewhere.id !== participant.personId) {
          throw new DomainError("guest_linked_elsewhere", "Esta sessão já está vinculada a outra pessoa.");
        }
        await tx.update(people).set({ userId: request.guestUserId }).where(eq(people.id, participant.personId));
        await tx
          .update(outingParticipants)
          .set({ confirmedAt: sql`now()` })
          .where(eq(outingParticipants.id, request.participantId));
      }

      await tx
        .update(outingJoinRequests)
        .set({ status: approve ? "approved" : "rejected", decidedBy: personId, decidedAt: sql`now()` })
        .where(eq(outingJoinRequests.id, request.id));
      return { name: request.name };
    }),
  );
}

export async function releaseParticipant(personId: string, outingId: string, participantId: string) {
  await adminOuting(personId, outingId);
  await asService(async () => {
    const released = await getDb()
      .update(outingParticipants)
      .set({ confirmedAt: null })
      .where(
        and(
          eq(outingParticipants.id, participantId),
          eq(outingParticipants.outingId, outingId),
          eq(outingParticipants.role, "member"),
          sql`exists (select 1 from people p where p.id = ${outingParticipants.personId} and p.account_approved_at is null)`,
        ),
      )
      .returning({ id: outingParticipants.id });
    if (released.length === 0) {
      throw new DomainError("participant_not_releasable", "Não é possível liberar este nome.");
    }
  });
}

export async function getGuestJoinStatus(guestUserId: string) {
  return asService(async () => {
    const [latest] = await getDb()
      .select({ status: outingJoinRequests.status, outingName: outings.name })
      .from(outingJoinRequests)
      .innerJoin(outings, eq(outings.id, outingJoinRequests.outingId))
      .where(eq(outingJoinRequests.guestUserId, guestUserId))
      .orderBy(desc(outingJoinRequests.createdAt))
      .limit(1);
    return latest ?? null;
  });
}

export async function countPendingJoinRequests(personId: string) {
  return asService(async () => {
    const [row] = await getDb()
      .select({ total: count() })
      .from(outingJoinRequests)
      .innerJoin(
        outingParticipants,
        and(
          eq(outingParticipants.outingId, outingJoinRequests.outingId),
          eq(outingParticipants.personId, personId),
          eq(outingParticipants.role, "admin"),
          isNotNull(outingParticipants.confirmedAt),
        ),
      )
      .where(eq(outingJoinRequests.status, "pending"));
    return row.total;
  });
}
