"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { OutingIcon } from "@/components/common/OutingIcon";
import { haptic } from "@/components/motion/haptics";
import { Dialog } from "@/components/motion/Overlay";
import { haptics } from "@/components/motion/tokens";
import { SettlementScene, type SceneExpense, type ScenePerson, type SceneTransfer } from "@/components/outing/SettlementScene";
import { Button } from "@/components/ui/button";
import type { OutingIcon as OutingIconData } from "@/domain/outing";

export type SceneData = {
  me: string;
  people: ScenePerson[];
  expenses: SceneExpense[];
  transfers: SceneTransfer[];
  manualCount: number;
  route: "inteligente" | "manual";
  explanation: string;
};

/** A short fingerprint of the balances: the scene plays once for each version of them. */
function versionOf(data: SceneData) {
  const text = JSON.stringify([data.people.map((person) => [person.personId, person.owedCents, person.netCents]), data.transfers.map((transfer) => [transfer.fromId, transfer.toId, transfer.amountCents])]);
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) | 0;
  return String(hash);
}
const storageKey = (outingId: string) => `gorole:scene:${outingId}`;

function seen(outingId: string, version: string) {
  try {
    return sessionStorage.getItem(storageKey(outingId)) === version;
  } catch {
    return false;
  }
}

function useScene(outingId: string, data: SceneData) {
  const router = useRouter();
  const [playing, setPlaying] = useState(false);
  const version = versionOf(data);
  const onDone = useCallback(() => {
    try {
      sessionStorage.setItem(storageKey(outingId), version);
    } catch {
      return;
    }
  }, [outingId, version]);
  const scene = (
    <SettlementScene
      open={playing}
      {...data}
      onDone={onDone}
      onClose={() => {
        setPlaying(false);
        router.push(`/roles/${outingId}?visao=divisao`, { scroll: false });
      }}
    />
  );
  return { scene, version, play: () => setPlaying(true) };
}

/**
 * "Fechar as contas" in the summary: asks first, then plays the scene; once seen, it opens the Acertos directly. On an
 * outing already closed it stays in gray, as "Contas fechadas": the closing is done.
 */
export function CloseAccountsButton({ outingId, name, icon, data, closed = false }: { outingId: string; name: string; icon: OutingIconData; data: SceneData; closed?: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const { scene, version, play } = useScene(outingId, data);

  if (closed) {
    return (
      <Button type="button" variant="secondary" size="lg" className="mt-1.5 w-full" disabled aria-label="Contas fechadas: o rolê foi encerrado">
        <svg viewBox="0 0 24 24" aria-hidden className="!size-[18px] fill-none stroke-muted-foreground" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        Contas fechadas
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="lg"
        className="mt-1.5 w-full"
        aria-haspopup="dialog"
        onClick={() => {
          haptic(haptics.touch);
          if (seen(outingId, version)) router.push(`/roles/${outingId}?visao=divisao`, { scroll: false });
          else setAsking(true);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden className="!size-[18px] fill-none stroke-mint" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        Fechar as contas
      </Button>
      <Dialog open={asking} onClose={() => setAsking(false)} title="Fechar as contas?">
        <OutingIcon icon={icon} name={name} size={50} className="-order-1" />
        <p className="text-sm leading-[1.45] text-muted-foreground">Vamos somar as despesas, dividir e montar a rota com menos Pix.</p>
        <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
          <Button type="button" variant="secondary" className="h-12 text-[15px]" onClick={() => setAsking(false)}>
            Agora não
          </Button>
          <Button
            type="button"
            variant="hero"
            className="h-12 text-[15px]"
            onClick={() => {
              setAsking(false);
              play();
            }}
          >
            Calcular
          </Button>
        </div>
      </Dialog>
      {scene}
    </>
  );
}
