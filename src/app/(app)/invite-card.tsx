"use client";

import { useState, useTransition } from "react";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { acceptInviteAction, declineInviteAction } from "./invite-actions";

/** An invite to an outing, answered right here: accepting opens the outing, declining tells the owner. */
export function InviteCard({ outingId, outingName, inviterName }: { outingId: string; outingName: string; inviterName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(work: () => Promise<{ error?: string }>) {
    setError(null);
    haptic(haptics.tap);
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        setError(result.error);
        haptic(haptics.error);
      }
    });
  }

  return (
    <li className="card-surface flex flex-col gap-3 border-primary-glow/70 p-4">
      <p className="text-sm">
        <b>{inviterName}</b> chamou você para <b>{outingName}</b>.
      </p>
      <div className="flex gap-2">
        <Button type="button" className="flex-1" disabled={pending} onClick={() => run(() => acceptInviteAction(outingId))}>
          Aceitar
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => declineInviteAction(outingId))}>
          Recusar
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
