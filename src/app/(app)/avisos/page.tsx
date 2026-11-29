import { Bell } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { getRenderProfile } from "@/server/auth";
import { listNotifications } from "@/server/push";
import { markAllReadAction } from "./actions";
import { NoticeList } from "./notice-list";

export const metadata: Metadata = {
  title: "Avisos · GoRolê",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

async function NotificationList() {
  const profile = await getRenderProfile();
  const notices = await listNotifications(profile.personId);

  if (notices.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[26px] border border-dashed border-primary-glow/40 bg-primary/8 p-8 text-center">
        <Bell className="size-8 text-muted-foreground" />
        <p className="font-semibold">Nenhum aviso por enquanto</p>
        <p className="text-sm text-muted-foreground">Pedidos para entrar no rolê e pagamentos a confirmar aparecem aqui.</p>
      </div>
    );
  }

  const hasUnread = notices.some((notice) => notice.readAt === null);
  return (
    <div className="flex flex-col gap-3">
      {hasUnread && (
        <form action={markAllReadAction} className="self-end">
          <Button type="submit" variant="secondary" size="sm">
            Marcar tudo como lido
          </Button>
        </form>
      )}
      <NoticeList notices={notices.map((notice) => ({ id: notice.id, title: notice.title, body: notice.body, when: dateFormat.format(notice.createdAt), unread: notice.readAt === null }))} />
    </div>
  );
}

export default function NoticesPage() {
  return (
    <>
      <PageHeader title="Avisos" description="O que precisa da sua atenção nos rolês." />
      <Suspense fallback={null}>
        <NotificationList />
      </Suspense>
    </>
  );
}
