import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRenderProfile } from "@/server/auth";
import { listOutings } from "@/server/outings";
import { listMyAwaitingPayments } from "@/server/payments";
import { ShareFlow } from "./share-flow";

export const metadata: Metadata = {
  title: "Enviar documento · GoRolê",
};

async function Share({ searchParams }: Pick<PageProps<"/compartilhar">, "searchParams">) {
  const query = await searchParams;
  const profile = await getRenderProfile();
  const [awaiting, outings] = await Promise.all([listMyAwaitingPayments(profile.personId), listOutings(profile.personId)]);

  return (
    <ShareFlow
      awaiting={awaiting.map((payment) => ({ id: payment.id, outingId: payment.outingId, outingName: payment.outingName, toName: payment.toName, amountCents: payment.amountCents }))}
      outings={outings.filter((outing) => outing.status === "active").map((outing) => ({ id: outing.id, name: outing.name }))}
      received={query.recebido === "1"}
      notReceived={query.aviso === "nao-recebido"}
    />
  );
}

export default function SharePage(props: PageProps<"/compartilhar">) {
  return (
    <>
      <PageHeader title="Enviar documento" description="Mande um comprovante de pagamento ou uma nota. O documento é lido no seu aparelho e você confere antes de qualquer coisa valer." backHref="/" />
      <Suspense fallback={<ListSkeleton rows={2} />}>
        <Share searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
