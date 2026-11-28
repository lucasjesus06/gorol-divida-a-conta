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

type Awaiting = { id: string; outingId: string; outingName: string; toName: string; amountCents: number };
type Outing = { id: string; name: string };
type Destination = "receipt" | "bill";

/**
 * Where a document goes: a receipt for a payment of yours that is waiting, or a note for a new bill.
 * It comes from the phone's share list, from the button, or from a file dropped here.
 */
export function ShareFlow({ awaiting, outings, received, notReceived }: { awaiting: Awaiting[]; outings: Outing[]; received: boolean; notReceived: boolean }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(notReceived ? "Não foi possível receber o arquivo compartilhado. Escolha o arquivo aqui." : null);
  const [dragging, setDragging] = useState(false);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [paymentId, setPaymentId] = useState(awaiting.length === 1 ? (awaiting[0]?.id ?? "") : "");
  const [confirmedPayment, setConfirmedPayment] = useState<string | null>(null);
  const [outingId, setOutingId] = useState(outings.length === 1 ? (outings[0]?.id ?? "") : "");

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
    setDestination(null);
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
    await savePendingDocument(file);
    router.push(`/roles/${outingId}/contas/nova?documento=1`);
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
        className={`card-surface flex flex-col items-start gap-3 border-2 border-dashed p-6 ${dragging ? "border-primary-glow" : "border-border"}`}
      >
        {file ? (
          <p className="text-sm">
            <span className="font-semibold">{file.name}</span> · {formatFileSize(file.size)}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Foto, print ou PDF de um comprovante ou de uma nota. No computador, arraste o arquivo para cá.</p>
        )}
        <Button type="button" variant={file ? "secondary" : "default"} onClick={() => picker.current?.click()}>
          {file ? "Trocar o documento" : "Enviar documento"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {file && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">O que é este documento?</h2>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={destination === "receipt" ? "default" : "secondary"} onClick={() => setDestination("receipt")}>
              Comprovante de pagamento
            </Button>
            <Button type="button" variant={destination === "bill" ? "default" : "secondary"} onClick={() => setDestination("bill")}>
              Nota para abrir conta
            </Button>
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
              <ReceiptSender outingId={chosenPayment.outingId} paymentId={chosenPayment.id} initialFile={file} />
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
          {outings.length === 0 ? (
            <p className="text-sm">Você não está em nenhum rolê aberto. Crie ou entre em um rolê para abrir uma conta.</p>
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
                </select>
              </label>
              <Button type="button" disabled={!outingId} onClick={() => void goToBill()}>
                Ler a nota
              </Button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
