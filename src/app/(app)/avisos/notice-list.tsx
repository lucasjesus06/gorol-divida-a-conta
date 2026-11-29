"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { openNotificationAction } from "./actions";
import "./notice-list.css";

type Notice = { id: string; title: string; body: string; when: string; unread: boolean };

/**
 * The notices, newest first. Unread ones carry a glowing dot; one that arrives after the screen opened (on a
 * refresh) slides in from the top, and a dot that goes away shrinks.
 */
export function NoticeList({ notices }: { notices: Notice[] }) {
  const [seen, setSeen] = useState(() => new Set(notices.map((notice) => notice.id)));
  const [arrived] = useState(() => new Set<string>());
  const fresh = notices.filter((notice) => !seen.has(notice.id));
  if (fresh.length) {
    fresh.forEach((notice) => arrived.add(notice.id));
    setSeen(new Set([...seen, ...fresh.map((notice) => notice.id)]));
  }

  return (
    <ul className="motion-stagger flex flex-col gap-2">
      {notices.map((notice) => (
        <li key={notice.id} className={cn(arrived.has(notice.id) && "notice-arrive")}>
          <form action={openNotificationAction}>
            <input type="hidden" name="id" value={notice.id} />
            <button type="submit" className={cn("card-surface flex w-full items-start gap-3 p-4 text-left hover:bg-accent/40", notice.unread && "border-primary-glow/60")}>
              <span aria-hidden className={cn("notice-dot", !notice.unread && "notice-dot-read")} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="font-semibold">
                    {notice.title}
                    {notice.unread && <span className="sr-only"> (não lido)</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{notice.when}</span>
                </span>
                <span className="text-sm text-muted-foreground">{notice.body}</span>
              </span>
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
