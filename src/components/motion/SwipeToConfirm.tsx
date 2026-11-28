"use client";

import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { haptic } from "./haptics";
import { haptics } from "./tokens";
import "./SwipeToConfirm.css";

/** How far the knob travels; beyond it the pull gives only a quarter. */
const TRAVEL = 150;
const RUBBER = 0.25;
const SEND_AT = 0.85;
const HALF = 0.5;

/**
 * Slide the button up to the end to send (more than 85 % sends; less springs back). Enter and Space send too,
 * and a plain tap nudges the button up as a hint. `onProgress` lights what is around it.
 */
export function SwipeToConfirm({ label, onConfirm, onProgress, disabled, icon }: { label: string; onConfirm: () => void; onProgress?: (progress: number) => void; disabled?: boolean; icon?: ReactNode }) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [nudge, setNudge] = useState(0);
  const drag = useRef({ startY: 0, distance: 0, half: false, almost: false });
  const progress = Math.min(1, offset / TRAVEL);

  function update(distance: number) {
    const visible = distance <= TRAVEL ? distance : TRAVEL + (distance - TRAVEL) * RUBBER;
    const value = Math.min(1, distance / TRAVEL);
    if (value >= HALF && !drag.current.half) {
      drag.current.half = true;
      haptic(haptics.half);
    }
    if (value >= SEND_AT && !drag.current.almost) {
      drag.current.almost = true;
      haptic(haptics.almost);
    }
    if (value < SEND_AT) drag.current.almost = false;
    setOffset(visible);
    onProgress?.(value);
  }

  return (
    <div className="swipe">
      <div aria-hidden className="swipe-glow" style={{ opacity: progress, transform: `scale(${0.6 + progress * 0.8})`, transition: dragging ? "none" : undefined }} />
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label} (ou pressione Enter)`}
        className={cn("swipe-knob", nudge > 0 && `swipe-nudge-${nudge % 2}`)}
        style={{ transform: `translateY(${-offset}px) scale(${1 + progress * 0.03})`, transition: dragging ? "none" : undefined }}
        onPointerDown={(event) => {
          drag.current = { startY: event.clientY, distance: 0, half: false, almost: false };
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
          haptic(haptics.touch);
        }}
        onPointerMove={(event) => {
          if (!dragging) return;
          drag.current.distance = Math.max(0, drag.current.startY - event.clientY);
          update(drag.current.distance);
        }}
        onPointerUp={() => {
          if (!dragging) return;
          setDragging(false);
          if (drag.current.distance / TRAVEL >= SEND_AT) {
            onConfirm();
            return;
          }
          if (drag.current.distance < 6) setNudge((count) => count + 1);
          setOffset(0);
          onProgress?.(0);
        }}
        onPointerCancel={() => {
          setDragging(false);
          setOffset(0);
          onProgress?.(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onConfirm();
          }
        }}
      >
        {icon ?? (
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span style={{ opacity: 1 - progress * 1.2 }}>{label}</span>
      </button>
    </div>
  );
}
