import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { OutingIcon as OutingIconData } from "@/domain/outing";
import { OutingHeaderIcon } from "./OutingHeaderIcon";
import "./OutingHeader.css";

/** The head of an open outing: its icon (where the icon of the list flies to), the name and a glow in its color. */
export function OutingHeader({ id, name, icon, subtitle, backHref }: { id: string; name: string; icon: OutingIconData; subtitle: string; backHref: string }) {
  return (
    <header className="outing-head motion-stagger">
      <span aria-hidden className="outing-head-glow motion-still" style={{ ["--pc" as string]: `var(--outing-${icon.color})` }} />
      <Link href={backHref} aria-label="Voltar" title="Voltar" className="outing-head-back">
        <ArrowLeft className="size-5" />
      </Link>
      <OutingHeaderIcon id={id} name={name} icon={icon} />
      <div className="outing-head-info">
        <h1>{name}</h1>
        <span>{subtitle}</span>
      </div>
    </header>
  );
}
