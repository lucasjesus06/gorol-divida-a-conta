import type { Metadata } from "next";
import { Suspense } from "react";
import { OutingIcon } from "@/components/common/OutingIcon";
import { Shell } from "@/components/layout/Shell";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getIdentity, getProfile } from "@/server/auth";
import { getJoinPage } from "@/server/join";
import { JoinAsAccount, JoinForm } from "./join-form";

export const metadata: Metadata = {
  title: "Entrar no rolê · GoRolê",
};

async function JoinGate({ params }: Pick<PageProps<"/entrar/[token]">, "params">) {
  const { token } = await params;
  // Logged in with an account, the place is found by the account: no name to pick, no phone to type.
  const identity = await getIdentity();
  const profile = identity?.kind === "account" ? await getProfile(identity.userId) : null;
  const page = await getJoinPage(token, profile?.personId);
  if (!page) {
    return <p className="text-sm">Este link não vale mais. Peça outro a quem organiza o rolê.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <OutingIcon icon={page.icon} name={page.outingName} size={100} />
        <p className="text-lg font-extrabold">{page.outingName}</p>
      </div>
      {page.viewer?.state === "invited" ? (
        <JoinAsAccount token={token} name={page.viewer.name} />
      ) : page.viewer?.state === "in" ? (
        <Button asChild variant="hero" size="lg">
          <Link href={`/roles/${page.outingId}`}>Você já está neste rolê: abrir</Link>
        </Button>
      ) : page.viewer?.state === "absent" ? (
        <p className="text-sm">Você não está na lista deste rolê. Peça a quem organiza para adicionar você.</p>
      ) : (
        <JoinForm token={token} participants={page.participants} />
      )}
    </div>
  );
}

export default function JoinPage(props: PageProps<"/entrar/[token]">) {
  return (
    <Shell lights>
      <section className="mt-4 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight">Entrar no rolê</h1>
          <p className="text-sm text-muted-foreground">
            Escolha o seu nome na lista e confirme o telefone que quem organiza cadastrou.
          </p>
        </div>
        <div className="card-surface p-6">
          <Suspense fallback={null}>
            <JoinGate params={props.params} />
          </Suspense>
        </div>
      </section>
    </Shell>
  );
}
