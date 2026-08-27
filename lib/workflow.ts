import "server-only";

import { prisma } from "./db";
import { AuthorizationError } from "./auth";
import type { SessionUser } from "./session";
import { recordAudit } from "./audit";
import { notify } from "./notifications";
import { resolveActingAuthority } from "./delegation";
import type { MemoStatus, StepStatus, StepType } from "./generated/prisma/enums";

/**
 * Sequential memo workflow (spec section 4).
 *
 * The workflow is modelled as an ordered list of WorkflowStep rows, one per
 * participant, plus a `currentPosition` pointer on the memo. Exactly one step
 * is ACTIVE at a time, and only that step's assignee (or an active delegate of
 * theirs) can act. Because the "whose turn is it" check reads the step's own
 * status inside the same transaction that writes the result, two participants
 * racing to act cannot both succeed.
 */

export type WorkflowAction =
  | "APPROVE"
  | "REJECT"
  | "REQUEST_CHANGES"
  | "COMPLETE_REVIEW";

export type ParticipantInput = {
  userId: string;
  stepType: StepType;
  label?: string | null;
};

/** Status a memo takes while waiting on a step of the given type. */
function statusForStepType(stepType: StepType): MemoStatus {
  return stepType === "REVIEW" ? "PENDING_REVIEW" : "PENDING_APPROVAL";
}

/**
 * Allocates the next memo reference number for an organization.
 * The counter lives on the Organization row and is incremented inside the
 * caller's transaction, so concurrent creates cannot collide on the number.
 */
export async function allocateMemoNumber(
  tx: Pick<typeof prisma, "organization">,
  organizationId: string,
): Promise<string> {
  const org = await tx.organization.update({
    where: { id: organizationId },
    data: { memoSequence: { increment: 1 } },
    select: { slug: true, memoSequence: true },
  });
  const year = new Date().getFullYear();
  const serial = String(org.memoSequence).padStart(4, "0");
  return `${org.slug.toUpperCase()}-${year}-${serial}`;
}

/**
 * Submits a draft (or resubmits after changes were requested) into the
 * workflow defined by `participants`.
 *
 * On resubmission the workflow restarts at the first participant. The memo
 * content has changed since the earlier approvals were given, so those
 * approvals no longer describe the document under review; every prior decision
 * is still preserved permanently in the comment thread and audit log, which is
 * what the timeline is built from.
 */
export async function submitMemo(
  memoId: string,
  user: SessionUser,
  participants: ParticipantInput[],
): Promise<void> {
  if (participants.length === 0) {
    throw new AuthorizationError("A workflow needs at least one participant.");
  }

  const seen = new Set<string>();
  for (const p of participants) {
    if (seen.has(p.userId)) {
      throw new AuthorizationError("The same user cannot appear twice in one workflow.");
    }
    seen.add(p.userId);
  }

  // Every participant must be an active member of the caller's organization.
  const validUsers = await prisma.user.findMany({
    where: {
      id: { in: participants.map((p) => p.userId) },
      organizationId: user.organizationId,
      isActive: true,
    },
    select: { id: true, name: true },
  });
  if (validUsers.length !== participants.length) {
    throw new AuthorizationError(
      "One or more workflow participants are not active users in your organization.",
    );
  }

  const submission = await prisma.$transaction(async (tx) => {
    const memo = await tx.memo.findFirst({
      where: { id: memoId, organizationId: user.organizationId },
      select: {
        id: true,
        authorId: true,
        status: true,
        submissionCount: true,
        submittedAt: true,
        subject: true,
        body: true,
        memoNumber: true,
        versionNumber: true,
      },
    });

    if (!memo) throw new AuthorizationError("Memo not found or you do not have access to it.");
    if (memo.authorId !== user.id) {
      throw new AuthorizationError("Only the author can submit this memo.");
    }
    if (memo.status !== "DRAFT" && memo.status !== "CHANGES_REQUESTED") {
      throw new AuthorizationError(`A memo with status ${memo.status} cannot be submitted.`);
    }

    const resubmission = memo.submissionCount > 0;
    const submissionNumber = memo.submissionCount + 1;

    // Snapshot the content being submitted so the historical version of a
    // submitted memo is never silently overwritten (spec section 17).
    await tx.memoVersion.upsert({
      where: { memoId_versionNumber: { memoId: memo.id, versionNumber: memo.versionNumber } },
      create: {
        memoId: memo.id,
        versionNumber: memo.versionNumber,
        subject: memo.subject,
        body: memo.body,
        editedById: user.id,
        submissionNumber,
      },
      update: { submissionNumber },
    });

    // Replace any previous round's steps with the newly declared sequence.
    await tx.workflowStep.deleteMany({ where: { memoId: memo.id } });
    await tx.workflowStep.createMany({
      data: participants.map((p, index) => ({
        memoId: memo.id,
        position: index,
        assigneeId: p.userId,
        stepType: p.stepType,
        label: p.label ?? null,
        status: (index === 0 ? "ACTIVE" : "PENDING") satisfies StepStatus as StepStatus,
      })),
    });

    const now = new Date();
    await tx.memo.update({
      where: { id: memo.id },
      data: {
        status: statusForStepType(participants[0]!.stepType),
        currentPosition: 0,
        submittedAt: memo.submittedAt ?? now,
        submissionCount: submissionNumber,
        lastActivityAt: now,
        completedAt: null,
        finalApproverId: null,
      },
    });

    await notify(
      {
        organizationId: user.organizationId,
        userIds: [participants[0]!.userId],
        type: "ACTION_REQUIRED",
        title: `${memo.memoNumber} needs your action`,
        message: `${user.name} submitted "${memo.subject}" for your ${
          participants[0]!.stepType === "REVIEW" ? "review" : "approval"
        }.`,
        memoId: memo.id,
      },
      tx,
    );

    // Everyone later in the chain is told they are now part of this workflow.
    const downstream = participants.slice(1).map((p) => p.userId);
    await notify(
      {
        organizationId: user.organizationId,
        userIds: downstream,
        type: "WORKFLOW_ASSIGNED",
        title: `You are in the workflow for ${memo.memoNumber}`,
        message: `${user.name} added you to the approval chain for "${memo.subject}".`,
        memoId: memo.id,
      },
      tx,
    );

    return { resubmission, memo };
  });

  await recordAudit({
    eventType: submission.resubmission ? "MEMO_RESUBMITTED" : "MEMO_SUBMITTED",
    description: `${submission.memo.memoNumber} submitted into a ${participants.length}-step workflow`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "Memo",
    entityId: memoId,
  });

  await recordAudit({
    eventType: "WORKFLOW_ASSIGNED",
    description: `${submission.memo.memoNumber} assigned to ${validUsers.length} participant(s)`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "Memo",
    entityId: memoId,
  });
}

/**
 * Performs a workflow action on the memo's currently active step.
 * Throws if the caller is not the active assignee (or their delegate), which
 * is what stops participant C acting while the memo still sits with B
 * (spec section 4.2).
 */
export async function actOnMemo(
  memoId: string,
  user: SessionUser,
  action: WorkflowAction,
  comment: string | null,
): Promise<void> {
  const trimmed = comment?.trim() || null;

  if (action === "REJECT" && !trimmed) {
    throw new AuthorizationError("A rejection must include a reason.");
  }
  if (action === "REQUEST_CHANGES" && !trimmed) {
    throw new AuthorizationError("A change request must explain what needs to change.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const memo = await tx.memo.findFirst({
      where: { id: memoId, organizationId: user.organizationId },
      include: {
        workflowSteps: { orderBy: { position: "asc" } },
        author: { select: { id: true, name: true } },
      },
    });

    if (!memo) throw new AuthorizationError("Memo not found or you do not have access to it.");
    if (memo.currentPosition === null) {
      throw new AuthorizationError("This memo is not currently awaiting a workflow action.");
    }

    const step = memo.workflowSteps.find((s) => s.position === memo.currentPosition);
    if (!step || step.status !== "ACTIVE") {
      throw new AuthorizationError("This memo is not currently awaiting a workflow action.");
    }

    // Turn check — the whole point of the sequential workflow.
    const authority = await resolveActingAuthority(user, step.assigneeId);
    if (!authority) {
      throw new AuthorizationError("It is not your turn to act on this memo.");
    }

    if (step.stepType === "REVIEW" && (action === "APPROVE" || action === "REJECT")) {
      throw new AuthorizationError("This step is a review; complete the review instead.");
    }
    if (step.stepType === "APPROVAL" && action === "COMPLETE_REVIEW") {
      throw new AuthorizationError("This step requires an explicit approval or rejection.");
    }

    const now = new Date();
    const stepStatus: StepStatus =
      action === "APPROVE"
        ? "APPROVED"
        : action === "REJECT"
          ? "REJECTED"
          : action === "REQUEST_CHANGES"
            ? "CHANGES_REQUESTED"
            : "REVIEWED";

    await tx.workflowStep.update({
      where: { id: step.id },
      data: {
        status: stepStatus,
        comment: trimmed,
        actedAt: now,
        actedById: authority.onBehalfOf ? user.id : null,
      },
    });

    if (trimmed) {
      await tx.comment.create({
        data: {
          memoId: memo.id,
          authorId: user.id,
          stepId: step.id,
          body: trimmed,
          type:
            action === "REJECT"
              ? "REJECTION"
              : action === "REQUEST_CHANGES"
                ? "CHANGE_REQUEST"
                : "APPROVAL",
          onBehalfOfId: authority.onBehalfOf,
        },
      });
    }

    const participantIds = memo.workflowSteps.map((s) => s.assigneeId);
    const actorLabel = authority.onBehalfOf
      ? `${user.name} (on behalf of the assigned participant)`
      : user.name;

    // ---- terminal: rejected
    if (action === "REJECT") {
      await tx.workflowStep.updateMany({
        where: { memoId: memo.id, position: { gt: step.position }, status: "PENDING" },
        data: { status: "SKIPPED" },
      });
      await tx.memo.update({
        where: { id: memo.id },
        data: { status: "REJECTED", currentPosition: null, completedAt: now, lastActivityAt: now },
      });
      await notify(
        {
          organizationId: user.organizationId,
          userIds: [memo.authorId, ...participantIds],
          type: "MEMO_REJECTED",
          title: `${memo.memoNumber} was rejected`,
          message: `${actorLabel} rejected "${memo.subject}": ${trimmed}`,
          memoId: memo.id,
        },
        tx,
      );
      return { outcome: "REJECTED" as const, memo, actorLabel };
    }

    // ---- returned to the author for changes
    if (action === "REQUEST_CHANGES") {
      await tx.workflowStep.updateMany({
        where: { memoId: memo.id, position: { gt: step.position }, status: "PENDING" },
        data: { status: "SKIPPED" },
      });
      await tx.memo.update({
        where: { id: memo.id },
        data: { status: "CHANGES_REQUESTED", currentPosition: null, lastActivityAt: now },
      });
      await notify(
        {
          organizationId: user.organizationId,
          userIds: [memo.authorId],
          type: "CHANGES_REQUESTED",
          title: `Changes requested on ${memo.memoNumber}`,
          message: `${actorLabel} asked for changes to "${memo.subject}": ${trimmed}`,
          memoId: memo.id,
        },
        tx,
      );
      return { outcome: "CHANGES_REQUESTED" as const, memo, actorLabel };
    }

    // ---- approved or review completed: advance
    const nextStep = memo.workflowSteps.find((s) => s.position === step.position + 1);

    if (!nextStep) {
      await tx.memo.update({
        where: { id: memo.id },
        data: {
          status: "APPROVED",
          currentPosition: null,
          completedAt: now,
          lastActivityAt: now,
          finalApproverId: authority.onBehalfOf ?? user.id,
        },
      });
      await notify(
        {
          organizationId: user.organizationId,
          userIds: [memo.authorId, ...participantIds],
          type: "WORKFLOW_COMPLETED",
          title: `${memo.memoNumber} is fully approved`,
          message: `${actorLabel} gave the final approval for "${memo.subject}".`,
          memoId: memo.id,
        },
        tx,
      );
      return { outcome: "APPROVED" as const, memo, actorLabel };
    }

    await tx.workflowStep.update({ where: { id: nextStep.id }, data: { status: "ACTIVE" } });
    await tx.memo.update({
      where: { id: memo.id },
      data: {
        status: statusForStepType(nextStep.stepType),
        currentPosition: nextStep.position,
        lastActivityAt: now,
      },
    });
    await notify(
      {
        organizationId: user.organizationId,
        userIds: [nextStep.assigneeId],
        type: "ACTION_REQUIRED",
        title: `${memo.memoNumber} needs your action`,
        message: `"${memo.subject}" reached you for ${
          nextStep.stepType === "REVIEW" ? "review" : "approval"
        }.`,
        memoId: memo.id,
      },
      tx,
    );
    return { outcome: "ADVANCED" as const, memo, actorLabel };
  });

  const auditEvent =
    action === "APPROVE"
      ? "WORKFLOW_APPROVED"
      : action === "REJECT"
        ? "WORKFLOW_REJECTED"
        : action === "REQUEST_CHANGES"
          ? "WORKFLOW_CHANGES_REQUESTED"
          : "WORKFLOW_REVIEWED";

  await recordAudit({
    eventType: auditEvent,
    description: `${result.actorLabel} performed ${action} on ${result.memo.memoNumber}`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "Memo",
    entityId: memoId,
  });

  if (result.outcome === "APPROVED") {
    await recordAudit({
      eventType: "WORKFLOW_COMPLETED",
      description: `${result.memo.memoNumber} completed with final approval`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memoId,
    });
  }
}

/** True when ordinary users may still edit the memo body. */
export function isEditable(status: MemoStatus): boolean {
  return status === "DRAFT" || status === "CHANGES_REQUESTED";
}

/** True once the workflow has finished and the memo is read-only. */
export function isTerminal(status: MemoStatus): boolean {
  return status === "APPROVED" || status === "REJECTED" || status === "CANCELLED";
}
