"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireUserStrict } from "@/lib/auth";
import { assertSameOrgUser } from "@/lib/tenant";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import type { FormState } from "@/lib/forms";
import { delegationSchema, firstError } from "@/lib/validation";

export async function createDelegationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireUserStrict();

    const parsed = delegationSchema.safeParse({
      delegateId: formData.get("delegateId"),
      startDate: formData.get("startDate"),
      endDate: formData.get("endDate"),
      reason: formData.get("reason") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error) };

    if (parsed.data.delegateId === user.id) {
      return { error: "You cannot delegate to yourself." };
    }

    const delegate = await assertSameOrgUser(parsed.data.delegateId, user);

    const startDate = new Date(parsed.data.startDate);
    const endDate = new Date(parsed.data.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return { error: "Enter valid start and end dates." };
    }
    // Include the whole of the final day.
    endDate.setHours(23, 59, 59, 999);
    if (endDate <= startDate) {
      return { error: "The end date must be after the start date." };
    }

    await prisma.delegation.create({
      data: {
        organizationId: user.organizationId,
        delegatorId: user.id,
        delegateId: delegate.id,
        startDate,
        endDate,
        reason: parsed.data.reason || null,
      },
    });

    await notify({
      organizationId: user.organizationId,
      userIds: [delegate.id],
      type: "WORKFLOW_ASSIGNED",
      title: `${user.name} delegated their approvals to you`,
      message: `You can act on ${user.name}'s workflow steps until the delegation ends. Their pending items appear in your inbox.`,
    });

    await recordAudit({
      eventType: "DELEGATION_CREATED",
      description: `${user.name} delegated authority to ${delegate.name}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Delegation",
      entityId: delegate.id,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: error.message };
    console.error("[delegation]", error);
    return { error: "Could not create the delegation. Please try again." };
  }

  revalidatePath("/delegations");
  return { success: "Delegation created." };
}

export async function revokeDelegationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireUserStrict();
    const id = String(formData.get("delegationId") ?? "");

    // Scoped to delegations this user granted, so nobody can revoke another
    // person's arrangement.
    const revoked = await prisma.delegation.updateMany({
      where: { id, delegatorId: user.id, organizationId: user.organizationId },
      data: { isActive: false },
    });
    if (revoked.count === 0) throw new AuthorizationError("That delegation no longer exists.");

    await recordAudit({
      eventType: "DELEGATION_REVOKED",
      description: `${user.name} revoked a delegation`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Delegation",
      entityId: id,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: error.message };
    console.error("[delegation revoke]", error);
    return { error: "Could not revoke the delegation." };
  }

  revalidatePath("/delegations");
  return { success: "Delegation revoked." };
}
