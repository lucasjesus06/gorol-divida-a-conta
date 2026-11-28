import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { OutingsScreen } from "../outings-screen";

export const metadata: Metadata = {
  title: "Novo rolê · GoRolê",
};

/** The address of "Novo rolê" opens the list with the sheet already up. */
export default function NewOutingPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <OutingsScreen startOpen />
    </Suspense>
  );
}
