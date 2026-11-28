import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/layout/Shell";
import { getProfile, requireAccount } from "@/server/auth";
import { FinishDeletionForm } from "./finish-form";

export const metadata: Metadata = {
  title: "Conta excluída · GoRolê",
};

async function Gate() {
  const identity = await requireAccount();
  const profile = await getProfile(identity.userId);
  if (!profile?.anonymized) {
    redirect("/");
  }
  return <FinishDeletionForm />;
}

export default function DeletedAccountPage() {
  return (
    <Shell center>
      <section className="flex flex-col gap-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Conta excluída</h1>
        <div className="card-surface p-6">
          <Suspense fallback={null}>
            <Gate />
          </Suspense>
        </div>
      </section>
    </Shell>
  );
}
