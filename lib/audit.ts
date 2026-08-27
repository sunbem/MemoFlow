import "server-only";

import { headers } from "next/headers";
import { prisma } from "./db";
import { clientIp } from "./session";

/**
 * Append-only audit log (spec section 18). Nothing in the application exposes
 * an update or delete path for these rows; administrators can read them and
 * ordinary users cannot reach them at all.
 */

type DbClient = Pick<typeof prisma, "auditLog">;

export type AuditEvent =
  | "USER_LOGIN"
  | "USER_LOGIN_FAILED"
  | "USER_LOGOUT"
  | "USER_CREATED"
  | "USER_ACTIVATED"
  | "USER_DEACTIVATED"
  | "USER_UPDATED"
  | "PASSWORD_CHANGED"
  | "PASSWORD_RESET_REQUESTED"
  | "PASSWORD_RESET_COMPLETED"
  | "ORGANIZATION_CREATED"
  | "ORGANIZATION_UPDATED"
  | "DEPARTMENT_CREATED"
  | "DEPARTMENT_UPDATED"
  | "CATEGORY_CREATED"
  | "CATEGORY_UPDATED"
  | "TEMPLATE_CREATED"
  | "TEMPLATE_UPDATED"
  | "MEMO_CREATED"
  | "MEMO_MODIFIED"
  | "MEMO_SUBMITTED"
  | "MEMO_RESUBMITTED"
  | "MEMO_DELETED"
  | "MEMO_CANCELLED"
  | "WORKFLOW_ASSIGNED"
  | "WORKFLOW_APPROVED"
  | "WORKFLOW_REJECTED"
  | "WORKFLOW_CHANGES_REQUESTED"
  | "WORKFLOW_REVIEWED"
  | "WORKFLOW_COMPLETED"
  | "COMMENT_ADDED"
  | "ATTACHMENT_UPLOADED"
  | "ATTACHMENT_DOWNLOADED"
  | "ATTACHMENT_DELETED"
  | "DELEGATION_CREATED"
  | "DELEGATION_REVOKED"
  | "MEMO_EXPORTED";

export async function recordAudit(
  input: {
    eventType: AuditEvent;
    description: string;
    organizationId?: string | null;
    userId?: string | null;
    entityType?: string | null;
    entityId?: string | null;
  },
  db: DbClient = prisma,
): Promise<void> {
  let ipAddress: string | null = null;
  try {
    ipAddress = clientIp(await headers());
  } catch {
    // headers() is unavailable outside a request (e.g. the seed script).
  }

  try {
    await db.auditLog.create({
      data: {
        eventType: input.eventType,
        description: input.description.slice(0, 500),
        organizationId: input.organizationId ?? null,
        userId: input.userId ?? null,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        ipAddress,
      },
    });
  } catch (error) {
    // Audit logging must never break the operation it is recording.
    console.error("[audit] failed to record", input.eventType, error);
  }
}
