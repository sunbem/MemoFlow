import { requireUser } from "@/lib/auth";
import { getInboxCount } from "@/lib/queries";
import { unreadNotificationCount } from "@/lib/notifications";
import { AppShell } from "@/components/app-shell";

/**
 * Every route inside this group is behind authentication. The check runs on
 * the server for each request, so it holds regardless of client-side routing.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  const [inboxCount, unreadCount] = await Promise.all([
    getInboxCount(user),
    unreadNotificationCount(user.id),
  ]);

  return (
    <AppShell user={user} inboxCount={inboxCount} unreadCount={unreadCount}>
      {children}
    </AppShell>
  );
}
