import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./CheckBox.css";

/** A 24 px box: checked, it turns into the gradient, grows a little with the spring and the check is drawn. */
export function CheckBox({ children, className, ...input }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={cn("check-label", className)}>
      <input type="checkbox" className="check-input" {...input} />
      <span aria-hidden className="check-box">
        <svg viewBox="0 0 20 20">
          <path d="M5 10.5l3.2 3.2L15 7" />
        </svg>
      </span>
      <span>{children}</span>
    </label>
  );
}
