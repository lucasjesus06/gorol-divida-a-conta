import { redirect } from "next/navigation";
import { Suspense } from "react";

async function ToNewExpense({ params, searchParams }: Pick<PageProps<"/roles/[id]/contas/nova">, "params" | "searchParams">) {
  const [{ id }, { documento }] = await Promise.all([params, searchParams]);
  return redirect(`/roles/${id}/despesas/nova${documento === "1" ? "?documento=1" : ""}`);
}

/** Bills are no longer opened: an old link (a notice, a bookmark) lands on the new expense, with the note if it came with one. */
export default function NewBillPage(props: PageProps<"/roles/[id]/contas/nova">) {
  return (
    <Suspense fallback={null}>
      <ToNewExpense params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
