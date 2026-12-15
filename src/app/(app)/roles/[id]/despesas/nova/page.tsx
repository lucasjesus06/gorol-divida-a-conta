import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { SheetPage } from "@/components/motion/SheetPage";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { getEffectiveSettings } from "@/server/outing-settings";
import { listPayers } from "@/server/expenses";
import { getOuting } from "@/server/outings";
import { listItemHistory } from "@/server/item-history";
import { ExpenseForm } from "../expense-form";

export const metadata: Metadata = {
  title: "Nova despesa · GoRolê",
};

async function NewExpense({ params, searchParams }: Pick<PageProps<"/roles/[id]/despesas/nova">, "params" | "searchParams">) {
  const { id } = await params;
  const { documento } = await searchParams;
  if (!isUuid(id)) {
    notFound();
  }
  const profile = await getRenderProfile();

  let people;
  try {
    people = await listPayers(profile.personId, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === "outing_not_found") {
      notFound();
    }
    throw error;
  }
  const [settings, itemHistory, outing] = await Promise.all([getEffectiveSettings(), listItemHistory(profile.personId), getOuting(profile.personId, id)]);
  const waiting = outing.participants.filter((participant) => !participant.joined).length;
  const canRegister = people.find((person) => person.personId === profile.personId)?.isPayer === true;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

  return (
    <SheetPage title="Nova despesa" closeHref={`/roles/${id}`}>
      {canRegister ? (
        <ExpenseForm
          cancelHref={`/roles/${id}`}
          outingId={id}
          me={profile.personId}
          idempotencyKey={crypto.randomUUID()}
          people={people}
          itemHistory={itemHistory}
          waiting={waiting}
          autoRead={documento === "1"}
          defaults={{ description: "", total: "", date: today, method: settings.defaultSplit, payers: {}, shares: {} }}
        />
      ) : (
        <p className="text-sm">Só o dono do rolê e os pagantes declarados registram despesas.</p>
      )}
    </SheetPage>
  );
}

export default function NewExpensePage(props: PageProps<"/roles/[id]/despesas/nova">) {
  return (
    <Suspense fallback={<ListSkeleton rows={2} />}>
      <NewExpense params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
