"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "gorole:complete-profile-dismissed";
const CHANGED = "gorole:complete-profile-changed";
// Without storage the dismissal lasts until the page is closed.
let dismissedInMemory = false;

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isDismissed() {
  try {
    return dismissedInMemory || window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return dismissedInMemory;
  }
}

/** Suggests the optional part of the registration. Dismissing it is remembered on this device only. */
export function CompleteProfileCard({ missing }: { missing: ("foto" | "apelido")[] }) {
  // Hidden on the server and until the device says it was not dismissed, so it does not flash and vanish.
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => true);

  if (dismissed) {
    return null;
  }

  function dismiss() {
    dismissedInMemory = true;
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Kept in memory only.
    }
    window.dispatchEvent(new Event(CHANGED));
  }

  return (
    <section className="card-surface flex flex-col gap-3 p-5" aria-label="Complete seu cadastro">
      <h2 className="text-lg font-bold">Complete seu cadastro</h2>
      <p className="text-sm text-muted-foreground">
        {missing.includes("foto") && "Coloque uma foto para os amigos te reconhecerem nos rolês. "}
        {missing.includes("apelido") && "Se quiser, escolha um apelido para as mensagens de cobrança. "}
        Você também pode cadastrar novas chaves Pix.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link href="/configuracoes/perfil">Completar agora</Link>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href="/configuracoes/pix">Chaves Pix</Link>
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
          Agora não
        </Button>
      </div>
    </section>
  );
}
