import "server-only";

import { prisma } from "./db";
import type { SessionUser } from "./session";
import { activeDelegatorIdsFor } from "./delegation";
import { visibleMemoWhere } from "./tenant";

/**
 * Shared read queries. Keeping the inbox definition in one place means the
 * dashboard counter, the sidebar badge and the inbox list can never drift
 * apart and show three different numbers.
 */

/** Memos whose active step is assigned to the user, or to somebody who delegated to them. */
export async function inboxWhere(user: SessionUser) {
  const delegatorIds = await activeDelegatorIdsFor(user);
  return {
    organizationId: user.organizationId,
    currentPosition: { not: null },
    workflowSteps: {
      some: {
        status: "ACTIVE" as const,
        assigneeId: { in: [user.id, ...delegatorIds] },
      },
    },
  };
}

const listInclude = {
  author: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  workflowSteps: {
    orderBy: { position: "asc" as const },
    include: { assignee: { select: { id: true, name: true } } },
  },
};

export type MemoListItem = Awaited<ReturnType<typeof listMemos>>[number];

export async function listMemos(
  where: object,
  take = 100,
  orderBy: object[] = [{ lastActivityAt: "desc" }],
) {
  return prisma.memo.findMany({ where, include: listInclude, orderBy, take });
}

export async function getInboxMemos(user: SessionUser, take = 100) {
  return listMemos(await inboxWhere(user), take);
}

export async function getInboxCount(user: SessionUser): Promise<number> {
  return prisma.memo.count({ where: await inboxWhere(user) });
}

/** Memos the user authored. */
export async function getMyMemos(user: SessionUser, take = 100) {
  return listMemos({ organizationId: user.organizationId, authorId: user.id }, take);
}

/** Finished workflows the user is allowed to see. */
export async function getCompletedMemos(user: SessionUser, take = 100) {
  const visible = await visibleMemoWhere(user);
  return listMemos({ AND: [visible, { status: { in: ["APPROVED", "REJECTED"] } }] }, take);
}

/** Finds the step a given user is currently expected to act on. */
export function activeStepFor(
  memo: { workflowSteps: { position: number; status: string; assigneeId: string }[] },
  userIds: string[],
) {
  return memo.workflowSteps.find(
    (step) => step.status === "ACTIVE" && userIds.includes(step.assigneeId),
  );
}

/** The participant a memo is currently waiting on, for list columns. */
export function currentParticipant(memo: {
  currentPosition: number | null;
  workflowSteps: { position: number; assignee: { name: string } }[];
}): string {
  if (memo.currentPosition === null) return "—";
  return (
    memo.workflowSteps.find((s) => s.position === memo.currentPosition)?.assignee.name ?? "—"
  );
}
