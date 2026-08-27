"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUserStrict } from "@/lib/auth";
import type { FormState } from "@/lib/forms";

/**
 * Notification state changes. Every write is scoped to the caller's own id, so
 * one user can never mark another user's notifications as read.
 */

export async function markNotificationReadAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUserStrict();
  const id = String(formData.get("notificationId") ?? "");

  await prisma.notification.updateMany({
    where: { id, userId: user.id },
    data: { isRead: true },
  });

  revalidatePath("/notifications");
  return { success: "Marked as read." };
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const user = await requireUserStrict();

  await prisma.notification.updateMany({
    where: { userId: user.id, isRead: false },
    data: { isRead: true },
  });

  revalidatePath("/notifications");
}
