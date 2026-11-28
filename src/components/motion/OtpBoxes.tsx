"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { OTP_LENGTH, normalizeCode } from "@/domain/otp";
import { cn } from "@/lib/utils";
import "./OtpBoxes.css";

/**
 * The access code, one box per digit, over a single real field: a screen reader finds one field, pasting and
 * the e-mail autofill work as in any field and the numeric keyboard opens. Each digit pops in; a wrong code
 * shakes the boxes (each new `shakeKey`) and a right one turns them mint in a wave.
 */
export function OtpBoxes({
  name,
  label,
  inputRef,
  describedBy,
  invalid,
  shakeKey,
  success,
  onValueChange,
}: {
  name: string;
  label: string;
  inputRef?: Ref<HTMLInputElement>;
  describedBy?: string;
  invalid?: boolean;
  /** Changes on every refused attempt, so the shake plays again. */
  shakeKey?: number;
  success?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const length = OTP_LENGTH;
  const active = Math.min(value.length, length - 1);
  const boxes = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shakeKey || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    boxes.current?.animate(
      [{ transform: "none" }, { transform: "translateX(-7px)", offset: 0.2 }, { transform: "translateX(7px)", offset: 0.4 }, { transform: "translateX(-5px)", offset: 0.6 }, { transform: "translateX(4px)", offset: 0.8 }, { transform: "none" }],
      { duration: 450, easing: "ease" },
    );
  }, [shakeKey]);

  function update(next: string) {
    const code = normalizeCode(next, length);
    setValue(code);
    onValueChange?.(code);
  }

  return (
    <div ref={boxes} className={cn("otp", invalid && "otp-err", success && "otp-ok")} style={{ ["--length" as string]: length }}>
      <input
        ref={inputRef}
        name={name}
        value={value}
        aria-label={label}
        onChange={(event) => update(event.target.value)}
        onPaste={(event) => {
          event.preventDefault();
          update(event.clipboardData.getData("text"));
        }}
        onFocus={(event) => {
          setFocused(true);
          event.currentTarget.setSelectionRange(event.currentTarget.value.length, event.currentTarget.value.length);
        }}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length * 2}
        required
        readOnly={success}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={"otp-input"}
      />
      {Array.from({ length }, (_, index) => {
        const digit = value[index] ?? "";
        const isActive = focused && !success && index === active && !(value.length === length && digit);
        return (
          <span key={index} aria-hidden className={cn("otp-box", isActive && "otp-active")} style={{ ["--i" as string]: index }}>
            {digit && (
              <span key={`${index}-${digit}`} className={"otp-digit"}>
                {digit}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
