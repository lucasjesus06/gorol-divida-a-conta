import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { requireAccount } from "@/server/auth";
import { loadProfile } from "@/server/profiles";
import { hasAcceptedTerms } from "@/server/terms";
import { TermsForm } from "./terms-form";
import { TermsSummary } from "./terms-summary";

export const metadata: Metadata = {
  title: "Termos de uso · GoRolê",
};

// This page must not go through getRenderProfile: that call sends people without the acceptance here.
async function TermsContent() {
  const identity = await requireAccount();
  const profile = await loadProfile(identity.userId);
  if (!profile) {
    redirect("/perfil");
  }
  if (await hasAcceptedTerms(profile.personId)) {
    redirect("/");
  }
  return (
    <>
      <TermsSummary />
      <TermsForm />
    </>
  );
}

export default function TermsPage() {
  return (
    // Accepting leaves to the left, out of focus, while the start screen comes in (terms-exit in globals.css).
    <ViewTransition exit="terms-exit">
      <div className="motion-stagger flex flex-col gap-2.5">
        <p className="text-[13px] font-semibold text-primary-glow">Termos de uso</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Antes de começar</h1>
        <p className="-mt-1 text-[15px] text-muted-foreground">Leia o resumo e aceite para usar o GoRolê.</p>
        <Suspense fallback={null}>
          <TermsContent />
        </Suspense>
      </div>
    </ViewTransition>
  );
}
