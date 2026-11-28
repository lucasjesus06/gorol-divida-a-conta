import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { MAX_PIX_KEYS, listMyPixKeys } from "@/server/pix";
import { requireAccount } from "@/server/auth";
import { loadProfile } from "@/server/profiles";
import { AddPixKeyForm, PixKeyRow } from "./pix-form";

export const metadata: Metadata = {
  title: "Chave Pix · GoRolê",
};

const typeLabels = { cpf: "CPF", cnpj: "CNPJ", phone: "Celular", email: "E-mail", random: "Chave aleatória" } as const;

async function PixContent() {
  const identity = await requireAccount();
  const profile = await loadProfile(identity.userId);
  if (!profile) {
    redirect("/perfil");
  }
  const keys = await listMyPixKeys(profile.personId);

  return (
    <div className="flex flex-col gap-6">
      {keys.length === 0 ? (
        <AddPixKeyForm first />
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              A chave marcada como <span className="font-semibold">Em uso</span> é a que seus amigos veem na hora de te pagar. Você pode ter até {MAX_PIX_KEYS}.
            </p>
            <ul className="flex flex-col gap-3">
              {keys.map((key) => (
                <PixKeyRow key={key.id} id={key.id} label={typeLabels[key.type]} display={key.display} isDefault={key.isDefault} />
              ))}
            </ul>
          </section>
          {keys.length < MAX_PIX_KEYS && (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">Adicionar outra chave</h2>
              <AddPixKeyForm first={false} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function PixPage() {
  return (
    <>
      <PageHeader title="Chaves Pix" description="Só quem te deve dinheiro vê a chave em uso, e apenas na hora de pagar." backHref="/configuracoes" />
      <div className="card-surface p-6">
        <Suspense fallback={null}>
          <PixContent />
        </Suspense>
      </div>
    </>
  );
}
