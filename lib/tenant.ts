import "server-only";

import { prisma } from "./db";
import { AuthorizationError } from "./auth";
import type { SessionUser } from "./session";
import { activeDelegatorIdsFor } from "./delegation";

/**
 * Tenant isolation (spec sections 2.1 and 21.3).
 *
 * Isolation is enforced by construction: no query in this application reads a
 * tenant-scoped table without an organizationId filter taken from the
 * server-side session. The helpers below are the only sanctioned way to reach
 * memos, so a missing filter would have to be a deliberate bypass rather than
 * an oversight. The organizationId is never accepted from the client.
 */

/**
 * The set of memos a given user may see, expressed as a Prisma `where` clause.
 *
 * - Organization administrators see every memo in their own organization.
 * - Everyone else sees memos they authored, memos they are a workflow
 *   participant on, and memos assigned to somebody who has delegated to them.
 *
 * The organizationId term is present in both branches, so it cannot be lost by
 * editing one of them later.
 */
export async function visibleMemoWhere(user: SessionUser) {
  if (user.role === "ORG_ADMIN") {
    return { organizationId: user.organizationId };
  }

  const delegatorIds = await activeDelegatorIdsFor(user);
  const participantIds = [user.id, ...delegatorIds];

  return {
    organizationId: user.organizationId,
    OR: [
      { authorId: { in: participantIds } },
      { workflowSteps: { some: { assigneeId: { in: participantIds } } } },
    ],
  };
}

/**
 * Loads a memo the caller is allowed to see, or throws. Every memo-detail
 * page, attachment download, PDF export and workflow action goes through this,
 * so an unauthorised id is rejected in one place rather than many.
 */
export async function getAccessibleMemo(memoId: string, user: SessionUser) {
  const where = await visibleMemoWhere(user);

  const memo = await prisma.memo.findFirst({
    where: { AND: [{ id: memoId }, where] },
    include: {
      author: { select: { id: true, name: true, email: true, designation: true } },
      department: { select: { id: true, name: true } },
      category: { select: { id: true, name: true } },
      organization: {
        select: { id: true, name: true, slug: true, contactEmail: true, contactPhone: true, address: true },
      },
      finalApprover: { select: { id: true, name: true } },
      workflowSteps: {
        orderBy: { position: "asc" },
        include: {
          assignee: { select: { id: true, name: true, email: true, designation: true } },
          actedBy: { select: { id: true, name: true } },
        },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          author: { select: { id: true, name: true, designation: true } },
          onBehalfOf: { select: { id: true, name: true } },
        },
      },
      attachments: {
        orderBy: { createdAt: "asc" },
        // `data` is deliberately excluded: attachment bytes are only ever read
        // by the download route, never bundled into a page payload.
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          createdAt: true,
          uploadedBy: { select: { id: true, name: true } },
        },
      },
      versions: {
        orderBy: { versionNumber: "desc" },
        include: { editedBy: { select: { id: true, name: true } } },
      },
    },
  });

  if (!memo) {
    // Deliberately identical to the message for a memo that does not exist:
    // distinguishing them would leak which ids are real (spec section 21.13).
    throw new AuthorizationError("Memo not found or you do not have access to it.");
  }

  return memo;
}

export type AccessibleMemo = Awaited<ReturnType<typeof getAccessibleMemo>>;

/** Confirms a referenced user belongs to the caller's organization. */
export async function assertSameOrgUser(userId: string, user: SessionUser) {
  const found = await prisma.user.findFirst({
    where: { id: userId, organizationId: user.organizationId },
    select: { id: true, isActive: true, name: true },
  });
  if (!found) throw new AuthorizationError("That user is not part of your organization.");
  if (!found.isActive) throw new AuthorizationError(`${found.name} is deactivated.`);
  return found;
}

/** Confirms a department belongs to the caller's organization. */
export async function assertSameOrgDepartment(departmentId: string, user: SessionUser) {
  const found = await prisma.department.findFirst({
    where: { id: departmentId, organizationId: user.organizationId },
    select: { id: true },
  });
  if (!found) throw new AuthorizationError("That department is not part of your organization.");
  return found;
}

/** Confirms a category belongs to the caller's organization. */
export async function assertSameOrgCategory(categoryId: string, user: SessionUser) {
  const found = await prisma.memoCategory.findFirst({
    where: { id: categoryId, organizationId: user.organizationId },
    select: { id: true },
  });
  if (!found) throw new AuthorizationError("That category is not part of your organization.");
  return found;
}
