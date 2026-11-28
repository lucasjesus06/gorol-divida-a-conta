import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { isApprovedPerson } from "@/server/access";
import { getRenderProfile } from "@/server/auth";
import { listOutings } from "@/server/outings";
import { listMyAwaitingPayments } from "@/server/payments";
import { ShareFlow } from "./share-flow";

export const metadata: Metadata = {
  title: "Enviar documento · GoRolê",
};

async function Share({ searchParams }: Pick<PageProps<"/compartilhar">, "searchParams">) {
  const query = await searchParams;
  const onlyNote = query.destino === "nota";
  const profile = await getRenderProfile();
  const [awaiting, outings, canCreate] = await Promise.all([listMyAwaitingPayments(profile.personId), listOutings(profile.personId), isApprovedPerson(profile.personId)]);
  const today = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  return (
    <>
      <PageHeader
        title={onlyNote ? "Enviar nota" : "Enviar documento"}
        description={
          onlyNote
            ? "Mande a foto ou o PDF de uma nota. Ela é lida no seu aparelho e você confere antes de abrir a conta. Se ainda não há rolê, dá para criar um agora."
            : "Mande um comprovante de pagamento ou uma nota. O documento é lido no seu aparelho e você confere antes de qualquer coisa valer."
        }
        backHref={onlyNote ? "/roles" : "/"}
      />
      <ShareFlow
        awaiting={awaiting.map((payment) => ({ id: payment.id, outingId: payment.outingId, outingName: payment.outingName, toName: payment.toName, amountCents: payment.amountCents }))}
        outings={outings.filter((outing) => outing.status === "active").map((outing) => ({ id: outing.id, name: outing.name }))}
        received={query.recebido === "1"}
        notReceived={query.aviso === "nao-recebido"}
        onlyNote={onlyNote}
        canCreate={canCreate}
        suggestedName={`Rolê de ${today}`}
      />
    </>
  );
}

export default function SharePage(props: PageProps<"/compartilhar">) {
  return (
    <Suspense fallback={<ListSkeleton rows={2} />}>
      <Share searchParams={props.searchParams} />
    </Suspense>
  );
}
