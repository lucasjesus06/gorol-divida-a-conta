"use client";

import { useState, useTransition } from "react";
import { haptics } from "@/components/motion/tokens";
import { Dialog } from "@/components/motion/Overlay";
import { useToast } from "@/components/motion/Toast";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { resetParameterAction, saveParameterAction } from "./actions";

export type ParameterRowItem = {
  key: string;
  label: string;
  description: string;
  unit: string;
  value: number;
  defaultValue: number;
  /** The default as it reads: the option's label, or the number with its unit. */
  defaultText: string;
  min: number;
  max: number;
  /** A choice is shown as buttons with these labels instead of a number field. */
  options?: readonly { value: number; label: string }[];
  isDefault: boolean;
};

export function ParameterRow({ item }: { item: ParameterRowItem }) {
  const [text, setText] = useState(String(item.value));
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ kind: "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const changed = text.trim() !== String(item.value);

  function run(work: () => Promise<{ error?: string }>, okText: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await work();
      setAsking(false);
      setMessage(result.error ? { kind: "error", text: result.error } : null);
      toast(result.error ? { text: result.error, vibrate: haptics.error } : { text: `${item.label}: ${okText}`, vibrate: haptics.tap });
    });
  }

  return (
    <li className="card-surface flex flex-col gap-3 p-4">
      <div>
        <p className="font-semibold">{item.label}</p>
        <p className="text-sm text-muted-foreground">{item.description}</p>
        <p className="text-xs text-muted-foreground">
          {item.options ? "" : `Entre ${item.min} e ${item.max} ${item.unit} · `}padrão {item.defaultText}
          {item.isDefault ? "" : " · alterado"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.options ? (
          <div role="radiogroup" aria-label={item.label} className="flex flex-wrap gap-2">
            {item.options.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                role="radio"
                aria-checked={text === String(option.value)}
                variant={text === String(option.value) ? "default" : "outline"}
                disabled={pending}
                onClick={() => setText(String(option.value))}
              >
                {option.label}
              </Button>
            ))}
          </div>
        ) : (
          <>
            <input
              aria-label={item.label}
              inputMode="numeric"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`${inputClass} max-w-28`}
            />
            <span className="text-sm text-muted-foreground">{item.unit}</span>
          </>
        )}
        <Button type="button" size="sm" variant="secondary" disabled={pending || !changed} aria-haspopup="dialog" onClick={() => setAsking(true)}>
          Salvar
        </Button>
        <Dialog open={asking} onClose={() => !pending && setAsking(false)} title="Salvar o parâmetro?">
          <p className="text-sm leading-[1.45] text-muted-foreground">Vale a partir de agora para todo mundo e não muda o que já foi registrado. Confirma?</p>
          <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
            <Button type="button" variant="secondary" className="h-12 text-[15px]" disabled={pending} onClick={() => setAsking(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="hero" className="h-12 text-[15px]" loading={pending} onClick={() => run(() => saveParameterAction({ key: item.key, value: text }), "Salvo.")}>
              Sim, salvar
            </Button>
          </div>
        </Dialog>
        {!item.isDefault && !asking && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setText(String(item.defaultValue));
              run(() => resetParameterAction(item.key), "Voltou ao padrão.");
            }}
          >
            Voltar ao padrão
          </Button>
        )}
      </div>
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message.text}
        </p>
      )}
    </li>
  );
}
