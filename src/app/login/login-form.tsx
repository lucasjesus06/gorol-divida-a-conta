"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { OtpInput } from "@/components/ui/otp-input";
import { RESEND_SECONDS } from "@/domain/otp";
import { sendCode, verifyCode, type SendCodeState, type VerifyCodeState } from "./actions";

/** The code was asked for again only when the countdown reaches zero, so a code that never came does not trap the person. */
function ResendCode({ email, sendAction, sending }: { email: string; sendAction: (formData: FormData) => void; sending: boolean }) {
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    const timer = setInterval(() => setSecondsLeft((current) => Math.max(0, current - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <form action={sendAction}>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="resend" value="1" />
      <Button type="submit" variant="ghost" size="sm" disabled={secondsLeft > 0 || sending}>
        {secondsLeft > 0 ? `Reenviar código em ${secondsLeft}s` : "Reenviar código"}
      </Button>
    </form>
  );
}

function CodeStep({
  email,
  next,
  notice,
  sendAction,
  sending,
  onChangeEmail,
}: {
  email: string;
  next: string;
  notice?: string;
  sendAction: (formData: FormData) => void;
  sending: boolean;
  onChangeEmail: () => void;
}) {
  const [verified, verifyAction, verifying] = useActionState<VerifyCodeState, FormData>(verifyCode, {});

  return (
    <div className="flex flex-col gap-4">
      <form action={verifyAction} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <p className="text-sm text-muted-foreground">
          Enviamos um código para <span className="font-semibold text-foreground">{email}</span>.
        </p>
        <OtpInput name="code" label="Código" describedBy={verified.error ? "login-erro" : undefined} invalid={Boolean(verified.error)} />
        {verified.error && (
          <p id="login-erro" role="alert" className="text-sm text-destructive">
            {verified.error}
          </p>
        )}
        <Button type="submit" disabled={verifying}>
          Entrar
        </Button>
      </form>
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ResendCode email={email} sendAction={sendAction} sending={sending} />
        <Button type="button" variant="ghost" size="sm" onClick={onChangeEmail}>
          Usar outro e-mail
        </Button>
      </div>
    </div>
  );
}

export function LoginForm({ next, deleted, ended }: { next: string; deleted?: boolean; ended?: boolean }) {
  const [sent, sendAction, sending] = useActionState<SendCodeState, FormData>(sendCode, {});
  // "Use another e-mail" goes back to the first step without reloading the page.
  const [dismissed, setDismissed] = useState<number | null>(null);

  if (sent.email && sent.sentAt && sent.sentAt !== dismissed) {
    return (
      <CodeStep
        key={sent.sentAt}
        email={sent.email}
        next={next}
        notice={sent.error}
        sendAction={sendAction}
        sending={sending}
        onChangeEmail={() => setDismissed(sent.sentAt ?? null)}
      />
    );
  }

  return (
    <form action={sendAction} className="flex flex-col gap-4">
      {deleted && (
        <p role="status" className="text-sm text-muted-foreground">
          Sua conta foi excluída.
        </p>
      )}
      {ended && (
        <p role="status" className="text-sm text-muted-foreground">
          Sua sessão foi encerrada. Entre de novo para continuar.
        </p>
      )}
      <label className="flex flex-col gap-2 text-sm font-medium">
        E-mail
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={sent.email ?? ""}
          className={inputClass}
          aria-describedby={sent.error || sent.missing ? "login-erro" : undefined}
        />
      </label>
      {sent.missing === "none" && (
        <p id="login-erro" role="alert" className="text-sm text-destructive">
          Não encontramos <span className="font-semibold">{sent.email}</span> entre as contas com acesso, então nenhum código foi enviado.{" "}
          <Link href="/pedir-acesso" className="font-semibold text-primary-glow hover:underline">
            Peça acesso
          </Link>
          .
        </p>
      )}
      {sent.missing === "pending" && (
        <p id="login-erro" role="alert" className="text-sm text-destructive">
          O pedido de acesso de <span className="font-semibold">{sent.email}</span> ainda está aguardando aprovação, então nenhum código foi enviado. Quando for aprovado, é só voltar aqui e entrar.
        </p>
      )}
      {sent.error && !sent.missing && (
        <p id="login-erro" role="alert" className="text-sm text-destructive">
          {sent.error}
        </p>
      )}
      <Button type="submit" disabled={sending}>
        Enviar código
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/pedir-acesso" className="font-semibold text-primary-glow hover:underline">
          Peça acesso
        </Link>
      </p>
    </form>
  );
}
