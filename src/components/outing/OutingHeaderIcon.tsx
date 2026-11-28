"use client";

import { useState, ViewTransition } from "react";
import { OutingIcon } from "@/components/common/OutingIcon";
import { peekArrival } from "@/components/motion/arrival";
import type { OutingIcon as OutingIconData } from "@/domain/outing";

/**
 * The icon in the outing header, where a flying icon lands: from a card of the list (same outing name) or,
 * right after creating the outing, from the preview of the "Novo rolê" sheet.
 */
export function OutingHeaderIcon({ id, name, icon }: { id: string; name: string; icon: OutingIconData }) {
  const [justCreated] = useState(() => {
    const arrival = peekArrival();
    return arrival?.kind === "created" && arrival.id === id;
  });
  return (
    <ViewTransition name={justCreated ? "outing-icon-new" : `outing-icon-${id}`} share="outing-morph">
      <OutingIcon icon={icon} name={name} size={50} className="motion-still" />
    </ViewTransition>
  );
}
