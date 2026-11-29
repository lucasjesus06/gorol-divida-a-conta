"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState, ViewTransition } from "react";
import { OutingIcon } from "@/components/common/OutingIcon";
import { markArrival } from "@/components/motion/arrival";
import { haptic } from "@/components/motion/haptics";
import { Sheet } from "@/components/motion/Overlay";
import { Toggle } from "@/components/motion/Toggle";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { DEFAULT_OUTING_ICON, OUTING_NAME_MAX_LENGTH, outingIconColors, outingIconEmojis, type OutingIcon as OutingIconData, type OutingKind } from "@/domain/outing";
import { cn } from "@/lib/utils";
import { createOutingAction, type CreateOutingState } from "./novo/actions";
import "./new-outing-sheet.css";

const kinds: { value: OutingKind; label: string; hint: string }[] = [
  { value: "event", label: "Pontual", hint: "Churrasco, viagem, festa" },
  { value: "recurring", label: "Recorrente", hint: "Turma que divide sempre" },
];
const colorNames = { violet: "Violeta", mint: "Menta", pink: "Rosa", blue: "Azul", amber: "Âmbar", orange: "Laranja" } as const;

/**
 * "Novo rolê": the button and its sheet. Each creation is a fresh sheet: the one that created an outing is thrown away in the
 * same step that goes to it, so coming back to this screen (back, the menu, a swipe) shows the list and never sends the person
 * to that outing again.
 */
export function NewOutingSheet({ startOpen = false, closeHref }: { startOpen?: boolean; /** Where to go when the sheet was opened by its own address. */ closeHref?: string }) {
  const [round, setRound] = useState(0);
  return <NewOutingRound key={round} startOpen={startOpen && round === 0} closeHref={closeHref} onCreated={() => setRound((current) => current + 1)} />;
}

/** The sheet with the icon preview. Creating flies the icon to the header of the new outing. */
function NewOutingRound({ startOpen, closeHref, onCreated }: { startOpen: boolean; closeHref?: string; onCreated: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState<CreateOutingState, FormData>(createOutingAction, {});
  const [icon, setIcon] = useState<OutingIconData>(DEFAULT_OUTING_ICON);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<OutingKind>("event");
  const [popKey, setPopKey] = useState(0);
  const created = state.outingId;

  function choose(next: Partial<OutingIconData>) {
    setIcon((current) => ({ ...current, ...next }));
    setPopKey((key) => key + 1);
    haptic(haptics.select);
  }

  function close() {
    setOpen(false);
    if (closeHref) router.replace(closeHref, { scroll: false });
  }

  // Created: the preview takes the shared name the new outing's header uses on arrival, and the navigation makes it fly there.
  useEffect(() => {
    if (!created) return;
    haptic(haptics.success);
    markArrival("created", created);
    startTransition(() => {
      onCreated();
      router.push(`/roles/${created}`);
    });
    // Runs once per created outing; this sheet is replaced in the same step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [created, router]);

  return (
    <>
      <Button type="button" variant="hero" size="lg" className="w-full" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        + Novo rolê
      </Button>
      <Sheet open={open} onClose={close} title="Novo rolê" leaving={Boolean(created)}>
        <form action={action} className="ov-contents new-outing-form">
          <div className="new-outing-preview">
            <div className="new-outing-float">
              {created ? (
                <ViewTransition name="outing-icon-new" share="outing-morph">
                  <OutingIcon icon={icon} name={name || "?"} size={100} />
                </ViewTransition>
              ) : (
                <OutingIcon key={popKey} icon={icon} name={name || "?"} size={100} className={popKey > 0 ? "outing-icon-pop" : undefined} />
              )}
            </div>
            <span className="new-outing-optional">Avatar do rolê · opcional</span>
          </div>
          <fieldset>
            <legend className="new-outing-label">Ícone</legend>
            <div className="new-outing-emojis scrollbar-none">
              <button type="button" aria-label="Sem ícone, usar a inicial" aria-pressed={icon.emoji === null} className={cn("new-outing-emoji new-outing-emoji-none", icon.emoji === null && "is-selected")} onClick={() => choose({ emoji: null })}>
                Aa
              </button>
              {outingIconEmojis.map((emoji) => (
                <button key={emoji} type="button" aria-label={emoji} aria-pressed={icon.emoji === emoji} className={cn("new-outing-emoji", icon.emoji === emoji && "is-selected")} onClick={() => choose({ emoji })}>
                  {emoji}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="new-outing-pick">
            <fieldset>
              <legend className="new-outing-label">Cor</legend>
              <div className="new-outing-colors">
                {outingIconColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={colorNames[color]}
                    aria-pressed={icon.color === color}
                    className={cn("new-outing-swatch", icon.color === color && "is-selected")}
                    style={{ ["--pc" as string]: `var(--outing-${color})` }}
                    onClick={() => choose({ color })}
                  />
                ))}
              </div>
            </fieldset>
            <Toggle checked={icon.shine} onChange={(event) => choose({ shine: event.target.checked })}>
              Brilho
            </Toggle>
          </div>
          <label className="new-outing-field">
            <span>Nome do rolê</span>
            <input name="name" required maxLength={OUTING_NAME_MAX_LENGTH} placeholder="Ex.: Churrasco da firma" autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <div role="radiogroup" aria-label="Tipo" className="new-outing-kinds">
            {kinds.map((option) => (
              <label key={option.value} className="new-outing-kind motion-press">
                <input type="radio" name="kind" value={option.value} checked={kind === option.value} onChange={() => setKind(option.value)} />
                <span>{option.label}</span>
                <small>{option.hint}</small>
              </label>
            ))}
          </div>
          <input type="hidden" name="iconEmoji" value={icon.emoji ?? ""} />
          <input type="hidden" name="iconColor" value={icon.color} />
          <input type="hidden" name="iconShine" value={icon.shine ? "on" : ""} />
          {state.error && (
            <p role="alert" className="text-center text-sm text-destructive">
              {state.error}
            </p>
          )}
          <Button type="submit" variant="hero" size="lg" loading={pending || Boolean(created)} disabled={!name.trim()}>
            Criar rolê
          </Button>
        </form>
      </Sheet>
    </>
  );
}
