import type { Metadata } from "next";
import { Suspense } from "react";
import { OrbitScene } from "@/components/motion/login/OrbitScene";
import { safeNextPath } from "@/domain/navigation";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Entrar · GoRolê",
};

async function LoginFormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, conta, sessao } = await searchParams;
  return <LoginForm next={safeNextPath(next)} deleted={conta === "excluida"} ended={sessao === "encerrada"} />;
}

/** The orbit stage stays put while the form, which depends on the address, streams in. */
export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="flex-1">
      <OrbitScene>
        <Suspense fallback={<LoginForm next="/" />}>
          <LoginFormWithNext searchParams={props.searchParams} />
        </Suspense>
      </OrbitScene>
    </main>
  );
}
