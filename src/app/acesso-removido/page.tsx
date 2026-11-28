import type { Metadata } from "next";
import { Suspense } from "react";
import { Shell } from "@/components/layout/Shell";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/login/actions";
import { requireAccount } from "@/server/auth";

export const metadata: Metadata = {
  title: "Acesso removido · GoRolê",
};

async function Gate() {
  await requireAccount();
  return (
    <form action={signOut} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">O seu acesso ao GoRolê foi removido por quem administra o aplicativo. Se acha que foi engano, fale com essa pessoa.</p>
      <Button type="submit">Sair</Button>
    </form>
  );
}

export default function AccessRemovedPage() {
  return (
    <Shell center>
      <section className="flex flex-col gap-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Acesso removido</h1>
        <div className="card-surface p-6">
          <Suspense fallback={null}>
            <Gate />
          </Suspense>
        </div>
      </section>
    </Shell>
  );
}
