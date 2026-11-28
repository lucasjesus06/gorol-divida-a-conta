import type { CSSProperties } from "react";
import type { OutingIcon as OutingIconData } from "@/domain/outing";
import { cn } from "@/lib/utils";
import "./OutingIcon.css";

/**
 * The outing icon: a rounded square in the outing color with its emoji or, without one, the first letter of
 * the name. With "brilho", a light runs around the border.
 */
export function OutingIcon({ icon, name, size = 50, className, style }: { icon: OutingIconData; name: string; size?: number; className?: string; style?: CSSProperties }) {
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("outing-icon", icon.shine && "outing-icon-shine", !icon.emoji && "outing-icon-letter", className)}
      style={{ ["--sz" as string]: `${size}px`, ["--pc" as string]: `var(--outing-${icon.color})`, ...style }}
    >
      {icon.emoji ?? letter}
    </span>
  );
}
