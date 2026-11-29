"use client";

import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { haptic } from "./haptics";
import { Dialog } from "./Overlay";
import { haptics } from "./tokens";

/**
 * A button that opens a confirmation dialog with the form of an irreversible or destructive action inside it.
 * The form keeps its own submit and errors; the dialog closes on "Cancelar", Esc or when the action is done
 * (the page refreshes and the trigger goes away).
 */
export function ActionDialog({
  label,
  title,
  description,
  variant = "secondary",
  size,
  className,
  destructive = true,
  children,
}: {
  label: string;
  title: string;
  description?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  destructive?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        aria-haspopup="dialog"
        onClick={() => {
          haptic(haptics.touch);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} destructive={destructive}>
        {description && <p className="text-sm leading-[1.45] text-muted-foreground">{description}</p>}
        <div className="mt-2 w-full text-left">{children}</div>
        <Button type="button" variant="ghost" className="h-11 w-full" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </Dialog>
    </>
  );
}
