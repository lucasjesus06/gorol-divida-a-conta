"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { markArrival } from "@/components/motion/arrival";
import { haptic } from "@/components/motion/haptics";
import { useLoginIntro, useOrbitControl, type OrbitControl } from "@/components/motion/login/OrbitScene";
import { OtpBoxes } from "@/components/motion/OtpBoxes";
import { haptics } from "@/components/motion/tokens";
import { OTP_LENGTH, RESEND_SECONDS } from "@/domain/otp";
import { cn } from "@/lib/utils";
import { sendCode, verifyCode, type SendCodeState, type VerifyCodeState } from "./actions";
import "./login-form.css";

/** After a right code, the logo jumps and the dive starts 750 ms later. */
const WARP_AFTER_MS = 750;
/** The code field gets the focus once the step has slid in. */
const FOCUS_AFTER_MS = 350;
/** The logo jumps up when the code is right: -520 px/s on its spring. */
const SUCCESS_IMPULSE = -520;

const rise = (index: number) => ({ ["--d" as string]: index }) as CSSProperties;
const subscribeNothing = () => () => {};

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

/** One code sent: a new one (resend) starts this form again, empty. */
function CodeForm({ email, next, orbit, inputRef }: { email: string; next: string; orbit: RefObject<OrbitControl | null>; inputRef: RefObject<HTMLInputElement | null> }) {
  const router = useRouter();
  const [verified, verifyAction, verifying] = useActionState<VerifyCodeState, FormData>(verifyCode, {});
  const [code, setCode] = useState("");
  const [shownError, setShownError] = useState<VerifyCodeState | null>(null);
  const [handled, setHandled] = useState<VerifyCodeState>(verified);
  const [refusals, setRefusals] = useState(0);
  const success = Boolean(verified.next);
  const invalid = Boolean(verified.error) && shownError === verified;

  // A new answer from the server: a refusal shakes and shows the message until the person types again.
  if (verified !== handled) {
    setHandled(verified);
    if (verified.error) {
      setShownError(verified);
      setRefusals((count) => count + 1);
    }
  }

  useEffect(() => {
    if (verified.error) haptic(haptics.error);
  }, [verified]);

  useEffect(() => {
    const destination = verified.next;
    if (!destination) return;
    haptic(haptics.success);
    orbit.current?.impulse(SUCCESS_IMPULSE);
    router.prefetch(destination);
    const timer = window.setTimeout(() => {
      const go = () => router.replace(destination);
      if (!orbit.current) {
        go();
        return;
      }
      orbit.current.startWarp({ onFlash: () => markArrival("warp"), onEnd: go });
    }, WARP_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [verified, orbit, router]);

  return (
    <form action={verifyAction} className="flex flex-col gap-2.5">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <OtpBoxes
        name="code"
        label="Código de 6 dígitos"
        inputRef={inputRef}
        describedBy={invalid ? "login-erro" : undefined}
        invalid={invalid}
        shakeKey={refusals}
        success={success}
        onValueChange={(value) => {
          setCode(value);
          setShownError(null);
        }}
      />
      <p id="login-erro" role="alert" className="login-error">
        {invalid ? verified.error : ""}
      </p>
      <Button type="submit" variant="hero" size="lg" loading={verifying} disabled={code.length < OTP_LENGTH || success} className={cn(success && "disabled:opacity-100")}>
        {success ? "Entrou ✓" : "Entrar"}
      </Button>
    </form>
  );
}

function CodeStep({
  active,
  email,
  sentAt,
  next,
  notice,
  orbit,
  sendAction,
  sending,
  onChangeEmail,
}: {
  active: boolean;
  email: string;
  sentAt: number;
  next: string;
  notice?: string;
  orbit: RefObject<OrbitControl | null>;
  sendAction: (formData: FormData) => void;
  sending: boolean;
  onChangeEmail: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  // The step is drawn once off to the right and only then becomes active, so it slides in.
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPlaced(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const shown = active && placed;

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => input.current?.focus({ preventScroll: true }), FOCUS_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [active, sentAt]);

  return (
    <div className={cn("login-step", shown && "login-active")} aria-hidden={!shown}>
      <h1 className="login-title">Código</h1>
      <p className="login-lead">
        Enviamos um código para <b>{email}</b>.
      </p>
      <CodeForm key={sentAt} email={email} next={next} orbit={orbit} inputRef={input} />
      {notice && (
        <p role="status" className={cn("login-message", "text-muted-foreground")}>
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ResendCode key={sentAt} email={email} sendAction={sendAction} sending={sending} />
        <Button type="button" variant="ghost" size="sm" onClick={onChangeEmail}>
          Usar outro e-mail
        </Button>
      </div>
    </div>
  );
}

export function LoginForm({ next, deleted, ended }: { next: string; deleted?: boolean; ended?: boolean }) {
  // The form streams in after the scene; it only follows the opening once it is hydrated itself.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const entered = useLoginIntro() && hydrated;
  const fallback = useRef<OrbitControl>(null);
  const orbit = useOrbitControl() ?? fallback;
  const [sent, sendAction, sending] = useActionState<SendCodeState, FormData>(sendCode, {});
  // "Use another e-mail" goes back to the first step without reloading the page.
  const [dismissed, setDismissed] = useState<number | null>(null);
  const codeActive = Boolean(sent.email && sent.sentAt && sent.sentAt !== dismissed);
  const emailError = sent.missing || (sent.error && !sent.sentAt);

  useEffect(() => {
    if (codeActive) haptic(haptics.tap);
  }, [codeActive]);

  return (
    <div className={cn("login-steps", entered && "login-in")}>
      <form action={sendAction} className={cn("login-step", !codeActive && "login-active", "login-left")} aria-hidden={codeActive}>
        <h1 className={cn("login-title", "login-st")} style={rise(0)}>
          Entrar
        </h1>
        <p className={cn("login-lead", "login-st")} style={rise(1)}>
          Sem senha: mandamos um código de 6 dígitos para o seu e-mail.
        </p>
        {deleted && (
          <p role="status" className={cn("login-message", "text-muted-foreground")}>
            Sua conta foi excluída.
          </p>
        )}
        {ended && (
          <p role="status" className={cn("login-message", "text-muted-foreground")}>
            Sua sessão foi encerrada. Entre de novo para continuar.
          </p>
        )}
        <label className={cn("login-field", "login-st")} style={rise(2)}>
          <span>E-mail</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="voce@email.com"
            required
            defaultValue={sent.email ?? ""}
            aria-describedby={emailError ? "login-erro-email" : undefined}
          />
        </label>
        {sent.missing === "none" && (
          <p id="login-erro-email" role="alert" className={cn("login-message", "text-destructive")}>
            Não encontramos <span className="font-semibold">{sent.email}</span> entre as contas com acesso, então nenhum código foi enviado.{" "}
            <Link href="/pedir-acesso" className="font-semibold text-primary-glow hover:underline">
              Peça acesso
            </Link>
            .
          </p>
        )}
        {sent.missing === "pending" && (
          <p id="login-erro-email" role="alert" className={cn("login-message", "text-destructive")}>
            O pedido de acesso de <span className="font-semibold">{sent.email}</span> ainda está aguardando aprovação, então nenhum código foi enviado. Quando for aprovado, é só voltar aqui e entrar.
          </p>
        )}
        {sent.error && !sent.missing && !sent.sentAt && (
          <p id="login-erro-email" role="alert" className={cn("login-message", "text-destructive")}>
            {sent.error}
          </p>
        )}
        <Button type="submit" variant="hero" size="lg" loading={sending && !codeActive} className="login-st" style={rise(3)}>
          Enviar código
        </Button>
        <p className={cn("login-foot", "login-st")} style={rise(4)}>
          Ainda não tem conta? <Link href="/pedir-acesso">Peça acesso</Link>
        </p>
      </form>
      {sent.email && sent.sentAt && (
        <CodeStep
          active={codeActive}
          email={sent.email}
          sentAt={sent.sentAt}
          next={next}
          notice={sent.error}
          orbit={orbit}
          sendAction={sendAction}
          sending={sending}
          onChangeEmail={() => setDismissed(sent.sentAt ?? null)}
        />
      )}
    </div>
  );
}
