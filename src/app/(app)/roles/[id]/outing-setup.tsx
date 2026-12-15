"use client";

import { peopleLabel } from "@/domain/people-count";
import Link from "next/link";
import { useEffect, useState } from "react";
import { avatarColor } from "@/components/common/Avatar";
import { OutingIcon } from "@/components/common/OutingIcon";
import { haptic } from "@/components/motion/haptics";
import { Sheet } from "@/components/motion/Overlay";
import { useToast } from "@/components/motion/Toast";
import { haptics } from "@/components/motion/tokens";
import { ActionRow } from "@/components/outing/ActionRow";
import type { OutingIcon as OutingIconData } from "@/domain/outing";
import { cn } from "@/lib/utils";
import { JoinLinkPanel, JoinRequestItem, useJoinDecision } from "./join-panel";
import { ParticipantsSheet } from "./participants-sheet";
import "./outing-people.css";

type Person = { id: string; displayName: string; joined: boolean; role: "admin" | "member" };
type Request = { id: string; name: string };

/** Who is in the outing: faces stacked, waiting ones dashed, a mint dot on whoever already came in. A tap opens the details. */
export function ParticipantsCard({ people, href }: { people: Person[]; href: string }) {
  // People added or let in since the screen opened pop in; the first drawing stays still.
  const [known, setKnown] = useState(() => new Map(people.map((person) => [person.id, person.joined])));
  const fresh = people.filter((person) => !known.has(person.id)).map((person) => person.id);
  const justJoined = people.filter((person) => known.get(person.id) === false && person.joined).map((person) => person.id);
  if (fresh.length || justJoined.length) {
    setKnown(new Map(people.map((person) => [person.id, person.joined])));
  }
  const [popping] = useState(() => new Set<string>());
  fresh.forEach((id) => popping.add(`new:${id}`));
  justJoined.forEach((id) => popping.add(`joined:${id}`));
  const waiting = people.filter((person) => !person.joined).length;

  return (
    <Link href={href} className="people-card motion-press" aria-label={`Participantes: ${peopleLabel(people.length - waiting, waiting)}. Ver detalhes`}>
      <div className="people-card-top">
        <b>Participantes</b>
        <span>
          {peopleLabel(people.length - waiting, waiting)} <span aria-hidden>›</span>
        </span>
      </div>
      <div className="people-stack" role="list">
        {people.map((person, index) => (
          <span
            key={person.id}
            role="listitem"
            title={person.displayName}
            aria-label={`${person.displayName}${person.joined ? "" : ", aguardando entrar"}`}
            className={cn(
              "people-face",
              person.joined ? "people-face-joined" : "people-face-wait",
              popping.has(`new:${person.id}`) && "people-pop",
              popping.has(`joined:${person.id}`) && "people-joined-pop",
            )}
            style={{ ["--c" as string]: avatarColor(person.displayName), ["--i" as string]: index }}
          >
            {person.displayName.slice(0, 1).toUpperCase()}
          </span>
        ))}
      </div>
      <span className="people-card-sub">{waiting ? `${waiting} aguardando entrar pelo link` : "Todo mundo entrou."}</span>
    </Link>
  );
}

/** Requests to join; one that arrives after the screen opened (on a refresh) is announced. */
export function JoinRequests({ outingId, requests }: { outingId: string; requests: Request[] }) {
  const toast = useToast();
  const { decide, decidingId } = useJoinDecision(new Map(requests.map((request) => [request.id, request.name])));
  const [seen, setSeen] = useState(() => new Set(requests.map((request) => request.id)));
  const [announced, setAnnounced] = useState<Request | null>(null);
  const arrived = requests.filter((request) => !seen.has(request.id));
  if (arrived.length) {
    setSeen(new Set([...seen, ...arrived.map((request) => request.id)]));
    setAnnounced(arrived[0] as Request);
  }
  useEffect(() => {
    if (announced) toast({ text: `${announced.name} pediu para entrar`, person: announced.name, vibrate: haptics.joinRequest });
  }, [announced, toast]);
  const [freshIds] = useState(() => new Set<string>());
  arrived.forEach((request) => freshIds.add(request.id));

  if (requests.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2.5">
      {requests.map((request) => (
        <JoinRequestItem key={request.id} outingId={outingId} request={request} fresh={freshIds.has(request.id)} decide={decide} deciding={decidingId === request.id} />
      ))}
    </ul>
  );
}

/**
 * The people part of an open outing, for its owner: the requests to join, the people card (or "Rolê criado!"),
 * and only the next step: add people while nobody else is on the list, the link while someone still has to
 * come in. The rest lives in the participants details.
 */
export function OutingSetup({
  outingId,
  name,
  icon,
  people,
  requests,
  linkActiveUntil,
  detailsHref,
}: {
  outingId: string;
  name: string;
  icon: OutingIconData;
  people: Person[];
  requests: Request[];
  linkActiveUntil: string | null;
  detailsHref: string;
}) {
  const [sheet, setSheet] = useState<"people" | "link" | null>(null);
  const others = people.filter((person) => person.role !== "admin");
  const waiting = people.some((person) => !person.joined);
  const open = (which: "people" | "link") => {
    haptic(haptics.touch);
    setSheet(which);
  };

  return (
    <div className="motion-stagger flex flex-col gap-2.5">
      <JoinRequests outingId={outingId} requests={requests} />
      {others.length === 0 ? (
        <div className="people-created">
          <OutingIcon icon={icon} name={name} size={44} />
          <b>Rolê criado!</b>
          <span>Agora chame a galera e lance as despesas. Dá para fazer agora ou durante o rolê.</span>
        </div>
      ) : (
        <ParticipantsCard people={people} href={detailsHref} />
      )}
      {others.length === 0 && <ActionRow icon="👥" title="Adicionar participantes" description="Nome e telefone de cada um" onClick={() => open("people")} />}
      {(others.length === 0 || waiting) && (
        <ActionRow
          icon="🔗"
          title="Gerar link do rolê"
          description={others.length === 0 ? "Adicione as pessoas antes de compartilhar" : linkActiveUntil ? "Link ativo · vale 3 dias" : "Vale 3 dias, com QR code"}
          next={others.length > 0 && !linkActiveUntil}
          onClick={() => open("link")}
        />
      )}
      <ParticipantsSheet outingId={outingId} names={people.map((person) => person.displayName)} open={sheet === "people"} onClose={() => setSheet(null)} />
      <Sheet open={sheet === "link"} onClose={() => setSheet(null)} title="Link do rolê">
        <JoinLinkPanel outingId={outingId} activeUntil={linkActiveUntil} hasPeople={others.length > 0} onAddPeople={() => open("people")} />
      </Sheet>
    </div>
  );
}

/** The owner's ways to bring people in, in the participants details: add by name and phone, or the link and its QR code. */
export function InviteRows({ outingId, names, linkActiveUntil }: { outingId: string; names: string[]; linkActiveUntil: string | null }) {
  const [sheet, setSheet] = useState<"people" | "link" | null>(null);
  const open = (which: "people" | "link") => {
    haptic(haptics.touch);
    setSheet(which);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <ActionRow icon="👥" title="Adicionar participantes" description="Nome e telefone de cada um" onClick={() => open("people")} />
      <ActionRow
        icon="🔗"
        title="Link do rolê"
        description={names.length <= 1 ? "Adicione as pessoas antes de compartilhar" : linkActiveUntil ? `Link ativo até ${linkActiveUntil}` : "Vale 3 dias, com QR code"}
        onClick={() => open("link")}
      />
      <ParticipantsSheet outingId={outingId} names={names} open={sheet === "people"} onClose={() => setSheet(null)} />
      <Sheet open={sheet === "link"} onClose={() => setSheet(null)} title="Link do rolê">
        <JoinLinkPanel outingId={outingId} activeUntil={linkActiveUntil} hasPeople={names.length > 1} onAddPeople={() => open("people")} />
      </Sheet>
    </div>
  );
}
