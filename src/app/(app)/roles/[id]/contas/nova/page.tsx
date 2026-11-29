import { redirect } from "next/navigation";

/** Bills are no longer opened: an old link (a notice, a bookmark) lands on the new expense, with the note if it came with one. */
export default async function NewBillPage(props: PageProps<"/roles/[id]/contas/nova">) {
  const [{ id }, { documento }] = await Promise.all([props.params, props.searchParams]);
  redirect(`/roles/${id}/despesas/nova${documento === "1" ? "?documento=1" : ""}`);
}
