"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { confirmUploadAction, requestUploadAction } from "@/app/(app)/arquivos/actions";
import { GlowEdge, ProcessingAurora } from "@/components/motion/Aurora";
import { haptic } from "@/components/motion/haptics";
import { ShimmerText } from "@/components/motion/ShimmerText";
import { SwipeToConfirm } from "@/components/motion/SwipeToConfirm";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/domain/money";
import { recordReceiptReadingAction } from "@/app/(app)/leituras/actions";
import { readDocument, type DocumentReading } from "@/lib/ocr/read-document";
import { createSupabaseUploadClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";
import { screenReceiptAction, sendReceiptAction } from "./actions";
import "./receipt-sender.css";

type Stage = "confirm" | "processing" | "ring" | "success" | "warn" | "error";
type Step = "reading" | "uploading" | "checking";

const stepLabels: Record<Step, string> = {
  reading: "Lendo o comprovante…",
  uploading: "Enviando comprovante…",
  checking: "Conferindo valor e destinatário…",
};
/** The process shows for at least this long, so a fast answer does not flicker. */
const MIN_PROCESSING_MS = 1200;
/** The spinning ring before it closes into the check. */
const RING_MS = 1100;

/**
 * Sends a Pix receipt: choose the file, check what will be sent and slide up to send. The file is read on this device
 * and the server says whether it can be sent at all (a document that is not a Pix receipt, cannot be read or is a
 * scheduled Pix is refused, leaving nothing behind); only then the payment is declared, the file saved and the
 * reading checked. The screen shows each real step and the real outcome: confirmed, waiting for the creditor
 * (something differs) or refused. A payment not declared yet is declared only when the person slides to send.
 */
export function ReceiptSender({
  outingId,
  paymentId,
  declare,
  creditorName,
  amountCents,
  outingName,
  initialFile,
  canSend = true,
}: {
  outingId: string;
  /** The payment the receipt is for; without it, `declare` creates it first. */
  paymentId?: string;
  declare?: () => Promise<{ paymentId?: string; error?: string }>;
  creditorName: string;
  amountCents: number;
  outingName: string;
  /** A document already chosen (shared from another app): the screen opens with it. */
  initialFile?: File;
  /** The payer can (still) send a receipt; after one is sent the screen stays to show the outcome. */
  canSend?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [stage, setStage] = useState<Stage>("confirm");
  const [step, setStep] = useState<Step>("reading");
  const [progress, setProgress] = useState(0);
  const [glow, setGlow] = useState(0);
  const [message, setMessage] = useState<{ title: string; text: string } | null>(null);
  const open = file !== null;

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    if (!element.open) element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, [open]);

  function close() {
    if (stage === "processing" || stage === "ring") return;
    setFile(null);
    setStage("confirm");
    setMessage(null);
    setGlow(0);
    if (input.current) input.current.value = "";
  }

  async function send() {
    if (!file || stage !== "confirm") return;
    haptic(haptics.send);
    setStage("processing");
    setStep("reading");
    const started = Date.now();
    const atLeast = async () => {
      const left = MIN_PROCESSING_MS - (Date.now() - started);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    };
    const refuse = async (title: string, text = "Envie o comprovante que o app do banco gera depois do Pix.") => {
      await atLeast();
      setMessage({ title, text });
      setStage("error");
      haptic(haptics.error);
    };
    try {
      let text = "";
      let measure: DocumentReading["measure"] | null = null;
      try {
        ({ text, measure } = await readDocument(file, setProgress));
      } catch {
        // A file that cannot be read is refused by the server just below, like any other document it does not recognize.
        text = "";
      }
      // How the reader did is kept (numbers and the outcome only), to improve it.
      const record = (outcome: "settled" | "review" | "refused", issueCodes: string[]) => {
        if (measure) void recordReceiptReadingAction({ measure, result: { outcome, issueCodes } });
      };
      const screened = await screenReceiptAction({ text });
      if (screened.error) {
        record("refused", screened.code ? [screened.code] : []);
        return refuse("Comprovante recusado", screened.error);
      }

      setStep("uploading");
      let payment = paymentId;
      if (!payment) {
        const declared = await declare?.();
        if (!declared?.paymentId) return refuse(declared?.error ?? "Não foi possível registrar o pagamento. Tente de novo.");
        payment = declared.paymentId;
      }
      const ticket = await requestUploadAction({ kind: "payment_receipt", outingId, subjectId: payment, mimeType: file.type, sizeBytes: file.size, name: file.name });
      if ("error" in ticket) return refuse(ticket.error);
      const { error: uploadError } = await createSupabaseUploadClient().storage.from(ticket.bucket).uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (uploadError) return refuse("Não foi possível enviar o arquivo. Tente de novo.");
      const saved = await confirmUploadAction(ticket.fileId, `/roles/${outingId}`);
      if (saved.error) return refuse(saved.error);

      setStep("checking");
      const outcome = await sendReceiptAction({ outingId, paymentId: payment, fileId: ticket.fileId, text });
      await atLeast();
      if (outcome.error) return refuse(outcome.error);
      record(outcome.outcome === "settled" ? "settled" : "review", (outcome.issues ?? []).map((issue) => issue.code));
      if (outcome.outcome === "settled") {
        setStage("ring");
        setTimeout(() => {
          setStage("success");
          haptic(haptics.success);
        }, RING_MS);
        return;
      }
      setMessage({ title: `Mandamos para ${creditorName} confirmar`, text: (outcome.issues ?? []).map((issue) => issue.message).join(" ") });
      setStage("warn");
      haptic(haptics.attention);
    } catch {
      await refuse("Não foi possível enviar o comprovante. Tente de novo.");
    } finally {
      setProgress(0);
    }
  }

  const status =
    stage === "warn" ? `Precisa da confirmação de ${creditorName}` : stage === "error" ? "Não deu certo" : `${stepLabels[step]}${step === "reading" && progress > 0 ? ` ${progress}%` : ""}`;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        aria-label="Enviar comprovante"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) setFile(chosen);
        }}
      />
      {canSend && (
        <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => input.current?.click()}>
          Enviar comprovante
        </Button>
      )}
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label="Enviar comprovante"
            className={cn("rc", stage !== "confirm" && "rc-processing", stage === "ring" && "rc-ring", stage === "success" && "rc-ring rc-success", stage === "warn" && "rc-warn", stage === "error" && "rc-error")}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <div aria-hidden className="rc-page-glow" />
            <div className="rc-top">Enviar comprovante</div>
            <div className="rc-confirm">
              <div aria-hidden className="rc-thumb">
                <svg viewBox="0 0 32 32">
                  <rect x="7" y="3" width="18" height="26" rx="3" fill="#fff" stroke="#1d1b2b" strokeWidth="1.8" />
                  <circle cx="16" cy="11" r="3.6" fill="oklch(0.85 0.15 175)" />
                  <path d="M14.3 11l1.2 1.2 2.2-2.4" stroke="#1d1b2b" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M11 18h10M11 21.5h10M11 25h6" stroke="#1d1b2b" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </div>
              <div className="rc-to">
                Para <b>{creditorName}</b>
              </div>
              <Amount cents={amountCents} />
              <div className="rc-desc">Rolê · {outingName}</div>
            </div>
            <div className="rc-sheet" style={{ ["--p" as string]: glow }}>
              <div className="rc-row">
                <span>Arquivo</span>
                <span className="truncate">{file?.name}</span>
              </div>
              <div className="rc-row">
                <span>Valor declarado</span>
                <span>{formatCents(amountCents)}</span>
              </div>
              <div className="rc-row">
                <span>Destinatário</span>
                <span>{creditorName}</span>
              </div>
              <SwipeToConfirm label="Deslize para enviar" onConfirm={send} onProgress={setGlow} disabled={stage !== "confirm"} />
              <Button type="button" variant="ghost" className="mt-1 h-11 w-full" onClick={close}>
                Cancelar
              </Button>
            </div>
            <ProcessingAurora shown={stage !== "confirm"} tone={stage === "warn" ? "attention" : stage === "error" ? "error" : "default"} className="rc-aurora" />
            <div aria-hidden className="rc-rocket">
              <div className="rc-trail" />
              <svg className="rc-arrow" viewBox="0 0 70 40">
                <path d="M6 34 L35 8 L64 34" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="rc-status" aria-live="polite">
              <ShimmerText text={status} done={stage === "warn" || stage === "error"} />
            </div>
            <div aria-hidden className="rc-ring-wrap">
              <div className="rc-ring-line" />
            </div>
            <div aria-hidden className="rc-burst" />
            <div className="rc-done" role={stage === "success" ? "status" : undefined}>
              <svg className="rc-check" viewBox="0 0 66 66" aria-hidden>
                <path d="M14 33 L27 46 L52 19" />
              </svg>
              <Amount cents={amountCents} className="rc-done-amount" />
              <div className="rc-s1">Pagamento confirmado</div>
              <div className="rc-s2">{creditorName} ainda pode contestar no prazo.</div>
              <Button type="button" variant="secondary" className="mt-[18px] h-11 px-6 text-sm" onClick={close} tabIndex={stage === "success" ? 0 : -1}>
                Concluir
              </Button>
            </div>
            <div className="rc-outbox" role={message ? "alert" : undefined}>
              <div aria-hidden className="rc-out-icon">
                {stage === "error" ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                )}
              </div>
              <h3>{message?.title}</h3>
              <p>{message?.text}</p>
              <Button
                type="button"
                variant="hero"
                size="lg"
                className="mt-auto w-full"
                tabIndex={message ? 0 : -1}
                onClick={() => {
                  const retry = stage === "error";
                  close();
                  if (retry) input.current?.click();
                }}
              >
                {stage === "error" ? "Tentar de novo" : "Entendi"}
              </Button>
            </div>
            <GlowEdge shown={stage === "success"} />
          </dialog>,
          document.body,
        )}
    </div>
  );
}

function Amount({ cents, className }: { cents: number; className?: string }) {
  const [whole, decimals] = formatCents(cents).split(",");
  return (
    <div className={cn("rc-amount", className)}>
      {whole}
      <span>,{decimals}</span>
    </div>
  );
}
