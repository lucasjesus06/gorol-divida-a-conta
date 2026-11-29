import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { SheetPage } from "@/components/motion/SheetPage";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { listPayers } from "@/server/expenses";
import { listItemHistory } from "@/server/item-history";
import { ExpenseListForm } from "./expense-list-form";

export const metadata: Metadata = {
  title: "Lista de despesas · GoRolê",
};

async function ExpenseList({ params }: Pick<PageProps<"/roles/[id]/despesas/lista">, "params">) {
  const { id } = await params;
  if (!isUuid(id)) {
    notFound();
  }
  const profile = await getRenderProfile();

  let people;
  let itemHistory: string[];
  try {
    [people, itemHistory] = await Promise.all([listPayers(profile.personId, id), listItemHistory(profile.personId)]);
  } catch (error) {
    if (error instanceof DomainError && error.code === "outing_not_found") {
      notFound();
    }
    throw error;
  }
  const canRegister = people.find((person) => person.personId === profile.personId)?.isPayer === true;

  return (
    <SheetPage title="Lista de despesas" closeHref={`/roles/${id}?visao=despesas`}>
      <p className="text-center text-sm leading-[1.45] text-muted-foreground">Anote várias de uma vez e divida depois.</p>
      {canRegister ? <ExpenseListForm outingId={id} cancelHref={`/roles/${id}?visao=despesas`} itemHistory={itemHistory} /> : <p className="text-sm">Só o dono do rolê e os pagantes declarados registram despesas.</p>}
    </SheetPage>
  );
}

export default function ExpenseListPage(props: PageProps<"/roles/[id]/despesas/lista">) {
  return (
    <Suspense fallback={<ListSkeleton rows={2} />}>
      <ExpenseList params={props.params} />
    </Suspense>
  );
}
