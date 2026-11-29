"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ReceiptSender } from "@/app/(app)/roles/[id]/pagamentos/receipt-sender";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { formatFileSize } from "@/domain/file-rules";
import { formatCents } from "@/domain/money";
import { validateDocument } from "@/domain/shared-document";
import { savePendingDocument, takePendingDocument } from "@/lib/pending-document";
import { createOutingForNoteAction } from "./actions";
import "./share-flow.css";

type Awaiting = { id: string; outingId: string; outingName: string; toName: string; amountCents: number };
type Outing = { id: string; name: string };
type Destination = "receipt" | "bill";

const NEW_OUTING = "new";

/**
 * Where a document goes: a receipt for a payment of yours that is waiting, or a note for a new bill.
 * It comes from the phone's share list, from the button, or from a file dropped here. Started from the outings
 * screen it is only a note, and the note can open an outing of its own.
 */
export function ShareFlow({
  awaiting,
  outings,
  received,
  notReceived,
  onlyNote,
  canCreate,
  suggestedName,
}: {
  awaiting: Awaiting[];
  outings: Outing[];
  received: boolean;
  notReceived: boolean;
  onlyNote: boolean;
  canCreate: boolean;
  /** The name proposed for an outing opened by the note. */
  suggestedName: string;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(notReceived ? "Não foi possível receber o arquivo compartilhado. Escolha o arquivo aqui." : null);
  const [dragging, setDragging] = useState(false);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [paymentId, setPaymentId] = useState(awaiting.length === 1 ? (awaiting[0]?.id ?? "") : "");
  const [confirmedPayment, setConfirmedPayment] = useState<string | null>(null);
  const [outingId, setOutingId] = useState(outings.length === 1 ? (outings[0]?.id ?? "") : outings.length === 0 && canCreate ? NEW_OUTING : "");
  const [newName, setNewName] = useState(suggestedName);
  const [creating, setCreating] = useState(false);

  async function accept(candidate: File) {
    setError(null);
    try {
      validateDocument(candidate, new Uint8Array(await candidate.slice(0, 16).arrayBuffer()));
    } catch (problem) {
      setFile(null);
      setError((problem as Error).message);
      return;
    }
    setFile(candidate);
    setDestination(onlyNote ? "bill" : null);
    setConfirmedPayment(null);
  }

  useEffect(() => {
    if (received) {
      void takePendingDocument().then((shared) => {
        if (shared) void accept(shared);
        else setError("O arquivo compartilhado não está mais aqui. Escolha o arquivo de novo.");
      });
    }
    // The shared document is picked up once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function goToBill() {
    if (!file || !outingId) return;
    let target = outingId;
    if (outingId === NEW_OUTING) {
      setCreating(true);
      const created = await createOutingForNoteAction(newName);
      if ("error" in created) {
        setCreating(false);
        setError(created.error);
        return;
      }
      target = created.outingId;
    }
    await savePendingDocument(file);
    router.push(`/roles/${target}/contas/nova?documento=1`);
  }

  const chosenPayment = awaiting.find((payment) => payment.id === confirmedPayment);

  return (
    <div className="flex flex-col gap-6">
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        aria-label="Escolher o documento"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) void accept(chosen);
          event.target.value = "";
        }}
      />
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const dropped = event.dataTransfer.files[0];
          if (dropped) void accept(dropped);
        }}
        className={`share-drop ${dragging ? "share-drop-over" : ""} ${file ? "share-drop-done" : ""}`}
      >
        {file ? (
          <p className="flex items-center gap-2.5 text-sm">
            <svg viewBox="0 0 66 66" aria-hidden className="share-check">
              <path d="M14 33 L27 46 L52 19" />
            </svg>
            <span>
              <span className="font-semibold">{file.name}</span> · {formatFileSize(file.size)}
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Foto, print ou PDF de um comprovante ou de uma nota. No computador, arraste o arquivo para cá.</p>
        )}
        <Button type="button" variant={file ? "secondary" : "hero"} size="lg" onClick={() => picker.current?.click()}>
          {file ? "Trocar o documento" : "Enviar documento"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {file && !onlyNote && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">O que é este documento?</h2>
          <div role="radiogroup" aria-label="O que é este documento?" className="grid grid-cols-2 gap-2">
            {(
              [
                ["receipt", "Comprovante de pagamento", "Pix que você já declarou"],
                ["bill", "Nota para abrir conta", "Cupom, NFC-e ou maquininha"],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={destination === value}
                className="motion-press flex flex-col gap-0.5 rounded-[18px] border border-input p-3 text-left aria-checked:border-primary-glow aria-checked:bg-primary/15"
                onClick={() => setDestination(value)}
              >
                <span className="text-sm font-bold">{label}</span>
                <small className="text-[11.5px] text-muted-foreground">{hint}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {file && destination === "receipt" && (
        <section className="card-surface flex flex-col gap-3 p-5">
          {awaiting.length === 0 ? (
            <p className="text-sm">
              Você não tem nenhum pagamento declarado esperando comprovante. Declare o pagamento no rolê e depois envie o comprovante.{" "}
              <Link href="/roles" className="font-semibold text-primary-glow hover:underline">
                Ver os rolês
              </Link>
            </p>
          ) : chosenPayment ? (
            <>
              <p className="text-sm">
                Comprovante do pagamento de {formatCents(chosenPayment.amountCents)} para {chosenPayment.toName} em {chosenPayment.outingName}.
              </p>
              <ReceiptSender outingId={chosenPayment.outingId} paymentId={chosenPayment.id} creditorName={chosenPayment.toName} amountCents={chosenPayment.amountCents} outingName={chosenPayment.outingName} initialFile={file} />
              <Link href={`/roles/${chosenPayment.outingId}?visao=pagamentos`} className="text-sm font-semibold text-primary-glow hover:underline">
                Ver os pagamentos do rolê
              </Link>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-2 text-sm font-medium">
                De qual pagamento é este comprovante
                <select value={paymentId} onChange={(event) => setPaymentId(event.target.value)} className={inputClass}>
                  <option value="" disabled>
                    Escolha
                  </option>
                  {awaiting.map((payment) => (
                    <option key={payment.id} value={payment.id}>
                      {formatCents(payment.amountCents)} para {payment.toName} · {payment.outingName}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="button" disabled={!paymentId} onClick={() => setConfirmedPayment(paymentId)}>
                Enviar o comprovante
              </Button>
            </>
          )}
        </section>
      )}

      {file && destination === "bill" && (
        <section className="card-surface flex flex-col gap-3 p-5">
          {outings.length === 0 && !canCreate ? (
            <p className="text-sm">Você não está em nenhum rolê aberto. Entre em um rolê para abrir uma conta.</p>
          ) : (
            <>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Em qual rolê
                <select value={outingId} onChange={(event) => setOutingId(event.target.value)} className={inputClass}>
                  <option value="" disabled>
                    Escolha
                  </option>
                  {outings.map((outing) => (
                    <option key={outing.id} value={outing.id}>
                      {outing.name}
                    </option>
                  ))}
                  {canCreate && <option value={NEW_OUTING}>Criar um rolê com esta nota</option>}
                </select>
              </label>
              {outingId === NEW_OUTING && (
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Nome do novo rolê
                  <input value={newName} onChange={(event) => setNewName(event.target.value)} required maxLength={80} className={inputClass} />
                </label>
              )}
              <Button type="button" disabled={!outingId || creating || (outingId === NEW_OUTING && newName.trim() === "")} onClick={() => void goToBill()}>
                {outingId === NEW_OUTING ? "Criar o rolê e ler a nota" : "Ler a nota"}
              </Button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
