import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { markAllNotificationsReadAction, markNotificationReadAction } from "./actions";
import { NotificationRow } from "./notification-row";

export const metadata: Metadata = { title: "Notifications" };

const TYPE_META: Record<string, { label: string; className: string }> = {
  ACTION_REQUIRED: { label: "Action required", className: "bg-brand-100 text-brand-700" },
  MEMO_APPROVED: { label: "Approved", className: "bg-emerald-100 text-emerald-700" },
  MEMO_REJECTED: { label: "Rejected", className: "bg-red-100 text-red-700" },
  CHANGES_REQUESTED: { label: "Changes requested", className: "bg-orange-100 text-orange-700" },
  COMMENT_ADDED: { label: "Comment", className: "bg-ink-100 text-ink-600" },
  MEMO_RESUBMITTED: { label: "Resubmitted", className: "bg-sky-100 text-sky-700" },
  WORKFLOW_COMPLETED: { label: "Completed", className: "bg-emerald-100 text-emerald-700" },
  WORKFLOW_ASSIGNED: { label: "Assigned", className: "bg-ink-100 text-ink-600" },
};

export default async function NotificationsPage() {
  const user = await requireUser();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { memo: { select: { id: true, memoNumber: true } } },
  });

  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={
          unread > 0 ? `${unread} unread` : "You are up to date."
        }
        actions={
          unread > 0 ? (
            <form action={markAllNotificationsReadAction}>
              <button type="submit" className="btn-secondary">
                Mark all as read
              </button>
            </form>
          ) : undefined
        }
      />

      {notifications.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink-700">No notifications yet</p>
          <p className="mt-1 text-sm text-ink-500">
            You will be told when a memo needs your action, or when one you are involved in moves
            forward.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {notifications.map((notification) => {
            const meta = TYPE_META[notification.type] ?? {
              label: "Update",
              className: "bg-ink-100 text-ink-600",
            };

            return (
              <li key={notification.id}>
                <div
                  className={`card flex flex-wrap items-start gap-3 p-4 ${
                    notification.isRead ? "" : "border-brand-200 bg-brand-50/40"
                  }`}
                >
                  {!notification.isRead && (
                    <span
                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-500"
                      aria-label="Unread"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`badge ${meta.className}`}>{meta.label}</span>
                      <span className="text-xs text-ink-400">
                        {formatDateTime(notification.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-ink-900">
                      {notification.title}
                    </p>
                    <p className="mt-0.5 break-words text-sm text-ink-600">
                      {notification.message}
                    </p>

                    {notification.memo && (
                      <Link
                        href={`/memos/${notification.memo.id}`}
                        className="mt-2 inline-block text-xs font-semibold text-brand-600 hover:text-brand-700"
                      >
                        Open {notification.memo.memoNumber} →
                      </Link>
                    )}
                  </div>

                  {!notification.isRead && (
                    <NotificationRow
                      notificationId={notification.id}
                      action={markNotificationReadAction}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
