"use client";

import { Bell, ChartColumn, History, Home, PartyPopper, Settings, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActivePath } from "./nav";

const icons = { home: Home, outings: PartyPopper, history: History, summary: Wallet, dashboard: ChartColumn, settings: Settings, bell: Bell } as const;

export function NavLink({
  href,
  label,
  icon,
  variant,
  badge,
}: {
  href: string;
  label: string;
  icon: keyof typeof icons;
  variant: "side" | "tab";
  badge?: number;
}) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href);
  const Icon = icons[icon];

  return (
    <Link
      href={href}
      // Switching menus does not pile up: from Início the menu is a step forward (back returns to Início); from any other
      // screen it takes that screen's place, so back keeps going up inside the menu the person was in, down to Início.
      replace={pathname !== "/"}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 text-sm font-semibold transition-colors",
        variant === "side"
          ? "rounded-2xl px-4 py-3 hover:bg-accent"
          : "flex-1 flex-col justify-center gap-1 py-2 text-[11px]",
        active ? (variant === "side" ? "text-foreground" : "text-primary-glow") : "text-muted-foreground",
      )}
    >
      <Icon className={cn("size-5", active && "text-primary-glow")} />
      {label}
      {badge ? (
        <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground" aria-label={`${badge} não lidos`}>
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Link>
  );
}
