import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { OutingsScreen } from "./outings-screen";

export const metadata: Metadata = {
  title: "Rolês · GoRolê",
};

export default function OutingsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <OutingsScreen />
    </Suspense>
  );
}
