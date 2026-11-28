import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./ActionRow.css";

/** A row that leads somewhere: icon, title, a line of description and a chevron (.act in roles.css). */
export function ActionRow({
  icon,
  title,
  description,
  href,
  onClick,
  highlight,
  next,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  href?: string;
  onClick?: () => void;
  /** The main option of a list. */
  highlight?: boolean;
  /** The next step to take: a glow and the "Próximo passo" badge. */
  next?: boolean;
}) {
  const className = cn("action-row motion-press", highlight && "action-row-main", next && "action-row-next");
  const content = (
    <>
      <span aria-hidden className="action-row-icon">
        {icon}
      </span>
      <span className="action-row-info">
        <b>{title}</b>
        <span>{description}</span>
      </span>
      {next ? <em className="action-row-pill">Próximo passo</em> : <span aria-hidden className="action-row-chevron">›</span>}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  );
}
