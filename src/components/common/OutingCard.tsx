"use client";

import Link from "next/link";
import { ViewTransition } from "react";
import { markArrival } from "@/components/motion/arrival";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import type { OutingIcon as OutingIconData } from "@/domain/outing";
import { cn } from "@/lib/utils";
import { OutingIcon } from "./OutingIcon";
import "./OutingCard.css";

export type OutingBadge = { text: string; tone: "attention" | "ok" };

/** An outing in a list. Opening it, its icon flies to the header of the outing. */
export function OutingCard({ id, name, icon, meta, badge, muted }: { id: string; name: string; icon: OutingIconData; meta: string; badge?: OutingBadge; muted?: boolean }) {
  return (
    <Link
      href={`/roles/${id}`}
      className="outing-card motion-press"
      onClick={() => {
        markArrival("morph");
        haptic(haptics.tap);
      }}
    >
      <ViewTransition name={`outing-icon-${id}`} share="outing-morph">
        <OutingIcon icon={icon} name={name} size={50} className={cn(muted && "saturate-50")} />
      </ViewTransition>
      <span className="outing-card-info">
        <b>{name}</b>
        <span>{meta}</span>
      </span>
      {badge && <em className={cn("outing-card-badge", badge.tone === "ok" && "outing-card-badge-ok")}>{badge.text}</em>}
    </Link>
  );
}
