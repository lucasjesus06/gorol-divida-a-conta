"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/common/Avatar";
import { cn } from "@/lib/utils";
import { haptic } from "./haptics";
import { durations } from "./tokens";
import styles from "./Toast.module.css";

type ToastMessage = { id: number; text: string; person?: string; vibrate?: number | readonly number[] };
type ShowToast = (message: Omit<ToastMessage, "id">) => void;

const ToastContext = createContext<ShowToast>(() => {});

/** Shows the result of an action at the top of the screen for 2.6 s, read by screen readers. */
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [on, setOn] = useState(false);
  const counter = useRef(0);

  const show = useCallback<ShowToast>((next) => {
    counter.current += 1;
    setOn(false);
    setMessage({ ...next, id: counter.current });
    if (next.vibrate !== undefined) haptic(next.vibrate);
  }, []);

  useEffect(() => {
    if (!message) return;
    const frame = requestAnimationFrame(() => setOn(true));
    const timer = window.setTimeout(() => setOn(false), durations.toast);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [message]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className={cn(styles.toast, !message && styles.idle, on && styles.on)}>
        {message?.person && <Avatar name={message.person} className="size-7 text-xs ring-0" />}
        <span>{message?.text}</span>
      </div>
    </ToastContext.Provider>
  );
}
