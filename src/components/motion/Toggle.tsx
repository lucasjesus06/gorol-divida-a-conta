import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./Toggle.css";

/** A 44×26 switch whose knob moves with the spring. */
export function Toggle({ children, className, ...input }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={cn("toggle", className)}>
      <input type="checkbox" role="switch" className="toggle-input" {...input} />
      <span aria-hidden className="toggle-track" />
      {children}
    </label>
  );
}
