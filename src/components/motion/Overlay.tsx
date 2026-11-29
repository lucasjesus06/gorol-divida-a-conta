"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { haptic } from "./haptics";
import { durations, haptics } from "./tokens";
import "./Overlay.css";

/** Pulling the handle further than this closes the sheet; less, and it goes back. */
const CLOSE_DISTANCE = 110;

const subscribeNothing = () => () => {};

let openOverlays = 0;
function markOverlay(delta: 1 | -1) {
  openOverlays = Math.max(0, openOverlays + delta);
  if (openOverlays > 0) {
    document.documentElement.dataset.overlay = "";
  } else {
    delete document.documentElement.dataset.overlay;
  }
}

type Phase = "closed" | "open" | "closing";

type OverlayProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** Called after the closing animation, when the content is gone. */
  onClosed?: () => void;
  /** The page is about to navigate away with the sheet open: it slides down during the view transition. */
  leaving?: boolean;
  className?: string;
};

/**
 * The base of sheets and dialogs: a real modal <dialog> (focus stays inside, the rest of the page is inert),
 * closed by Esc, by the backdrop or by the caller, with the focus going back to where it was.
 */
function Overlay({ open, onClose, onClosed, title, children, variant, className, role, leaving }: OverlayProps & { variant: "sheet" | "dialog"; role?: "dialog" | "alertdialog" }) {
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const dragStart = useRef(0);
  const titleId = useId();
  // The portal only exists after hydration, so the server HTML and the first client render match.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);

  if (open && phase !== "open") {
    setPhase("open");
  }
  if (!open && phase === "open") {
    setPhase("closing");
    setShown(false);
  }

  // A screen the router keeps hidden runs this cleanup and, when it shows again, the effect below. A modal that was open
  // then closes instead of coming back over the screen. React in development runs a cleanup and the effect again in the
  // same step, which is not a return: that case is told apart because nothing else ran in between.
  const cleanedNow = useRef(false);
  const hiddenWhileOpen = useRef(false);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });

  useEffect(() => {
    const element = dialog.current;
    const sameStep = cleanedNow.current;
    cleanedNow.current = false;
    if (phase !== "open" || !element) {
      hiddenWhileOpen.current = false;
      return;
    }
    if (hiddenWhileOpen.current && !sameStep) {
      hiddenWhileOpen.current = false;
      latestClose.current();
      return;
    }
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!element.open) element.showModal();
    markOverlay(1);
    haptic(haptics.touch);
    // One frame closed first, so the panel slides in from below instead of appearing.
    const frame = requestAnimationFrame(() => setShown(true));
    return () => {
      cancelAnimationFrame(frame);
      markOverlay(-1);
      // A screen kept hidden by the router (or gone) must not leave a modal open over the next one.
      if (element.open) element.close();
      cleanedNow.current = true;
      queueMicrotask(() => {
        if (cleanedNow.current) {
          cleanedNow.current = false;
          hiddenWhileOpen.current = true;
        }
      });
    };
  }, [phase, hydrated]);

  // iPhone: the keyboard covers the bottom of the screen without shrinking it, so the sheet goes up by the part the
  // keyboard covers and the field being typed in is brought into view.
  useEffect(() => {
    const element = dialog.current;
    const viewport = window.visualViewport;
    if (phase !== "open" || variant !== "sheet" || !element || !viewport) return;
    const follow = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      element.style.setProperty("--keyboard", `${covered}px`);
      element.style.setProperty("--visible-height", `${viewport.height}px`);
      const field = document.activeElement;
      if (covered > 0 && field instanceof HTMLElement && element.contains(field)) field.scrollIntoView({ block: "center" });
    };
    follow();
    viewport.addEventListener("resize", follow);
    viewport.addEventListener("scroll", follow);
    return () => {
      viewport.removeEventListener("resize", follow);
      viewport.removeEventListener("scroll", follow);
    };
  }, [phase, variant, hydrated]);

  useEffect(() => {
    if (phase !== "closing") {
      return;
    }
    const timer = window.setTimeout(() => {
      dialog.current?.close();
      setPhase("closed");
      returnFocus.current?.focus({ preventScroll: true });
      onClosed?.();
    }, durations.sheetOut);
    return () => window.clearTimeout(timer);
  }, [phase, onClosed]);

  if (phase === "closed" || !hydrated) {
    return null;
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    dragStart.current = event.clientY;
    setDrag(0);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (drag === null) return;
    const raw = event.clientY - dragStart.current;
    // Down follows the finger; up resists.
    setDrag(raw > 0 ? raw : -Math.sqrt(-raw) * 2);
  }
  function onPointerUp() {
    if (drag === null) return;
    const pulled = drag;
    setDrag(null);
    if (pulled > CLOSE_DISTANCE) onClose();
  }

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      role={role}
      className={cn("ov-root", shown && "ov-on")}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div aria-hidden className="ov-backdrop" style={leaving ? { viewTransitionName: "sheet-backdrop" } : undefined} onClick={onClose} />
      {variant === "sheet" ? (
        <div
          className={cn("ov-sheet", drag !== null && "ov-dragging", className)}
          style={{ ...(leaving ? { viewTransitionName: "sheet-panel" } : {}), ...(drag !== null ? { ["--drag" as string]: `${drag}px` } : {}) }}
        >
          <div className="ov-handle" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            <span aria-hidden className="ov-grab" />
            <h2 id={titleId} className="ov-title">
              {title}
            </h2>
          </div>
          {children}
        </div>
      ) : (
        <div className={cn("ov-dialog", className)}>
          <h2 id={titleId} className="ov-dialog-title">
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>,
    document.body,
  );
}

/** A panel that comes up from the bottom; dragging its handle down more than 110 px closes it. */
export function Sheet(props: OverlayProps) {
  return <Overlay {...props} variant="sheet" />;
}

/** A confirmation in the middle of the screen. */
export function Dialog({ destructive, ...props }: OverlayProps & { destructive?: boolean }) {
  return <Overlay {...props} variant="dialog" role={destructive ? "alertdialog" : "dialog"} />;
}
