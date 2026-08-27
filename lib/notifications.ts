import "server-only";

import { prisma } from "./db";
import type { NotificationType } from "./generated/prisma/enums";

/**
 * In-application notifications (spec section 10). Delivery is a database row
 * plus an unread count in the header; there is no external mail provider, which
 * keeps the deployment self-contained and avoids shipping API keys.
 */

type DbClient = Pick<typeof prisma, "notification">;

export async function notify(
  input: {
    organizationId: string;
    userIds: string[];
    type: NotificationType;
    title: string;
    message: string;
    memoId?: string | null;
  },
  db: DbClient = prisma,
): Promise<void> {
  const recipients = [...new Set(input.userIds)].filter(Boolean);
  if (recipients.length === 0) return;

  await db.notification.createMany({
    data: recipients.map((userId) => ({
      organizationId: input.organizationId,
      userId,
      type: input.type,
      title: input.title.slice(0, 200),
      message: input.message.slice(0, 500),
      memoId: input.memoId ?? null,
    })),
  });
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}
