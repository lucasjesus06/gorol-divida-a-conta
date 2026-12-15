"use client";

import { Button } from "@/components/ui/button";

/** What shows when a screen fails to load (for example, the database or the login service did not answer). */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold">Não foi possível abrir esta tela agora</h1>
      <p className="text-sm text-muted-foreground">O serviço pode estar fora do ar por um instante. Seus dados estão salvos. Tente de novo em alguns minutos.</p>
      <Button type="button" onClick={() => retry()}>
        Tentar de novo
      </Button>
    </main>
  );
}
