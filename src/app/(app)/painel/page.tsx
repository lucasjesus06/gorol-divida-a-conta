import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { parsePeriod } from "@/domain/dashboard";
import type { OutingIcon } from "@/domain/outing";
import { getRenderProfile } from "@/server/auth";
import { getDashboard } from "@/server/dashboard";
import { listOutings } from "@/server/outings";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = {
  title: "Painel · GoRolê",
};

async function DashboardContent({ searchParams }: Pick<PageProps<"/painel">, "searchParams">) {
  const period = parsePeriod((await searchParams).periodo);
  const profile = await getRenderProfile();
  const [dashboard, outings] = await Promise.all([getDashboard(profile.personId, period), listOutings(profile.personId)]);
  const icons: Record<string, OutingIcon> = Object.fromEntries(outings.map((outing) => [outing.id, outing.icon]));
  return <DashboardView dashboard={dashboard} icons={icons} />;
}

export default function DashboardPage(props: PageProps<"/painel">) {
  return (
    <>
      <PageHeader title="Painel" description="Seus números: gastos, rolês, com quem você divide e quando o dinheiro chega." />
      <Suspense fallback={<ListSkeleton />}>
        <DashboardContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
