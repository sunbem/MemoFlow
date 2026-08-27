"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireUserStrict } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { type FormState, formValues } from "@/lib/forms";
import {
  assertSameOrgCategory,
  assertSameOrgDepartment,
  assertSameOrgUser,
  getAccessibleMemo,
} from "@/lib/tenant";
import {
  actOnMemo,
  allocateMemoNumber,
  isEditable,
  isTerminal,
  submitMemo,
  type ParticipantInput,
} from "@/lib/workflow";
import {
  commentSchema,
  firstError,
  memoSchema,
  optionalId,
  participantSchema,
  workflowActionSchema,
} from "@/lib/validation";

/**
 * Server actions for everything a user does to a memo.
 *
 * Each one re-authenticates from the session cookie and re-checks
 * authorisation against the database. Nothing trusts a hidden field, an id in
 * the URL, or the fact that the UI only renders a button when the action is
 * allowed (spec section 2.3).
 */

/** Never surface an internal error message to the browser (spec section 21.13). */
function toFormState(error: unknown, values?: Record<string, string>): FormState {
  if (error instanceof AuthorizationError) return { error: error.message, values };
  console.error("[memo action]", error);
  return { error: "Something went wrong. Please try again.", values };
}

function parseParticipants(raw: FormDataEntryValue | null): ParticipantInput[] {
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new AuthorizationError("Define at least one workflow participant.");
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new AuthorizationError("The workflow could not be read. Please rebuild it.");
  }
  const parsed = participantSchema.array().min(1).max(12).safeParse(decoded);
  if (!parsed.success) {
    throw new AuthorizationError("The workflow is not valid. Please rebuild it.");
  }
  return parsed.data.map((p) => ({
    userId: p.userId,
    stepType: p.stepType,
    label: p.label ?? null,
  }));
}

// ------------------------------------------------------------------- create

export async function createMemoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, [
    "subject",
    "body",
    "departmentId",
    "categoryId",
    "priority",
  ]);

  let memoId: string;
  try {
    const user = await requireUserStrict();

    const parsed = memoSchema.safeParse({
      subject: formData.get("subject"),
      body: formData.get("body"),
      departmentId: optionalId(formData.get("departmentId")),
      categoryId: optionalId(formData.get("categoryId")),
      priority: formData.get("priority") ?? "NORMAL",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };
    const input = parsed.data;

    if (input.departmentId) await assertSameOrgDepartment(input.departmentId, user);
    if (input.categoryId) await assertSameOrgCategory(input.categoryId, user);

    const memo = await prisma.$transaction(async (tx) => {
      const memoNumber = await allocateMemoNumber(tx, user.organizationId);
      const created = await tx.memo.create({
        data: {
          organizationId: user.organizationId,
          memoNumber,
          subject: input.subject,
          body: input.body,
          authorId: user.id,
          // Falls back to the author's own department when none is chosen.
          departmentId: input.departmentId ?? user.departmentId,
          categoryId: input.categoryId ?? null,
          priority: input.priority,
          status: "DRAFT",
        },
      });
      // Version 1 is recorded up front so the history starts at creation.
      await tx.memoVersion.create({
        data: {
          memoId: created.id,
          versionNumber: 1,
          subject: created.subject,
          body: created.body,
          editedById: user.id,
          submissionNumber: 0,
        },
      });
      return created;
    });

    await recordAudit({
      eventType: "MEMO_CREATED",
      description: `Memo ${memo.memoNumber} created: "${memo.subject}"`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });

    memoId = memo.id;
  } catch (error) {
    return toFormState(error, values);
  }

  revalidatePath("/memos");
  redirect(`/memos/${memoId}`);
}

// --------------------------------------------------------------------- edit

export async function updateMemoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, [
    "subject",
    "body",
    "departmentId",
    "categoryId",
    "priority",
  ]);
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    const existing = await getAccessibleMemo(memoId, user);

    if (existing.authorId !== user.id) {
      throw new AuthorizationError("Only the author can edit this memo.");
    }
    if (!isEditable(existing.status)) {
      throw new AuthorizationError(
        "This memo is in a workflow and can no longer be edited. Ask a participant to request changes first.",
      );
    }

    const parsed = memoSchema.safeParse({
      subject: formData.get("subject"),
      body: formData.get("body"),
      departmentId: optionalId(formData.get("departmentId")),
      categoryId: optionalId(formData.get("categoryId")),
      priority: formData.get("priority") ?? "NORMAL",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };
    const input = parsed.data;

    if (input.departmentId) await assertSameOrgDepartment(input.departmentId, user);
    if (input.categoryId) await assertSameOrgCategory(input.categoryId, user);

    const contentChanged =
      existing.subject !== input.subject || existing.body !== input.body;

    await prisma.$transaction(async (tx) => {
      // A memo that has already been through a submission gets a new version
      // rather than overwriting the one reviewers saw (spec section 17).
      const bumpVersion = contentChanged && existing.submissionCount > 0;
      const nextVersion = bumpVersion ? existing.versionNumber + 1 : existing.versionNumber;

      await tx.memo.update({
        where: { id: existing.id },
        data: {
          subject: input.subject,
          body: input.body,
          departmentId: input.departmentId ?? null,
          categoryId: input.categoryId ?? null,
          priority: input.priority,
          versionNumber: nextVersion,
          lastActivityAt: new Date(),
        },
      });

      if (bumpVersion) {
        await tx.memoVersion.create({
          data: {
            memoId: existing.id,
            versionNumber: nextVersion,
            subject: input.subject,
            body: input.body,
            editedById: user.id,
            submissionNumber: 0,
          },
        });
      } else if (contentChanged) {
        // Still a draft: keep version 1 in step with the draft content.
        await tx.memoVersion.updateMany({
          where: { memoId: existing.id, versionNumber: existing.versionNumber },
          data: { subject: input.subject, body: input.body, editedById: user.id },
        });
      }
    });

    await recordAudit({
      eventType: "MEMO_MODIFIED",
      description: `Memo ${existing.memoNumber} edited`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: existing.id,
    });
  } catch (error) {
    return toFormState(error, values);
  }

  revalidatePath(`/memos/${memoId}`);
  redirect(`/memos/${memoId}`);
}

// ------------------------------------------------------------- delete draft

export async function deleteDraftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const user = await requireUserStrict();
    const memoId = String(formData.get("memoId") ?? "");
    const memo = await getAccessibleMemo(memoId, user);

    if (memo.authorId !== user.id) {
      throw new AuthorizationError("Only the author can delete this draft.");
    }
    if (memo.status !== "DRAFT") {
      throw new AuthorizationError("Only a draft can be deleted. Cancel the memo instead.");
    }

    await prisma.memo.delete({ where: { id: memo.id } });

    await recordAudit({
      eventType: "MEMO_DELETED",
      description: `Draft ${memo.memoNumber} deleted`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath("/memos");
  redirect("/memos");
}

// ------------------------------------------------------------------- submit

export async function submitMemoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    const participants = parseParticipants(formData.get("participants"));

    // Every participant must belong to the caller's organization. submitMemo
    // re-checks this too; doing it here produces the clearer message.
    for (const p of participants) await assertSameOrgUser(p.userId, user);

    await submitMemo(memoId, user, participants);
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  revalidatePath("/inbox");
  redirect(`/memos/${memoId}?submitted=1`);
}

// ------------------------------------------------------------ workflow acts

export async function workflowAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();

    const parsed = workflowActionSchema.safeParse({
      action: formData.get("action"),
      comment: formData.get("comment") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error) };

    await actOnMemo(memoId, user, parsed.data.action, parsed.data.comment ?? null);
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  revalidatePath("/inbox");
  revalidatePath("/dashboard");
  return { success: "Your decision has been recorded." };
}

// ------------------------------------------------------------------ comment

export async function addCommentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    // getAccessibleMemo is the authorisation check: it only returns memos the
    // caller may see, so an outsider cannot comment by posting an id.
    const memo = await getAccessibleMemo(memoId, user);

    const parsed = commentSchema.safeParse({ body: formData.get("body") });
    if (!parsed.success) return { error: firstError(parsed.error) };

    if (memo.status === "DRAFT") {
      throw new AuthorizationError("A draft has no discussion thread yet.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.comment.create({
        data: {
          memoId: memo.id,
          authorId: user.id,
          body: parsed.data.body,
          type: "GENERAL",
        },
      });
      await tx.memo.update({
        where: { id: memo.id },
        data: { lastActivityAt: new Date() },
      });

      const recipients = [
        memo.authorId,
        ...memo.workflowSteps.map((s) => s.assigneeId),
      ].filter((id) => id !== user.id);

      await notify(
        {
          organizationId: user.organizationId,
          userIds: recipients,
          type: "COMMENT_ADDED",
          title: `New comment on ${memo.memoNumber}`,
          message: `${user.name} commented on "${memo.subject}".`,
          memoId: memo.id,
        },
        tx,
      );
    });

    await recordAudit({
      eventType: "COMMENT_ADDED",
      description: `${user.name} commented on ${memo.memoNumber}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  return { success: "Comment added." };
}

// ------------------------------------------------------------------- cancel

export async function cancelMemoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    const memo = await getAccessibleMemo(memoId, user);

    const isAuthor = memo.authorId === user.id;
    if (!isAuthor && user.role !== "ORG_ADMIN") {
      throw new AuthorizationError("Only the author or an administrator can cancel this memo.");
    }
    if (isTerminal(memo.status) || memo.status === "DRAFT") {
      throw new AuthorizationError("This memo cannot be cancelled.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.workflowStep.updateMany({
        where: { memoId: memo.id, status: { in: ["ACTIVE", "PENDING"] } },
        data: { status: "SKIPPED" },
      });
      await tx.memo.update({
        where: { id: memo.id },
        data: {
          status: "CANCELLED",
          currentPosition: null,
          completedAt: new Date(),
          lastActivityAt: new Date(),
        },
      });
      await notify(
        {
          organizationId: user.organizationId,
          userIds: memo.workflowSteps.map((s) => s.assigneeId),
          type: "MEMO_REJECTED",
          title: `${memo.memoNumber} was cancelled`,
          message: `${user.name} cancelled "${memo.subject}".`,
          memoId: memo.id,
        },
        tx,
      );
    });

    await recordAudit({
      eventType: "MEMO_CANCELLED",
      description: `${memo.memoNumber} cancelled by ${user.name}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  return { success: "Memo cancelled." };
}

// --------------------------------------------------------------- attachment

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
]);

const ALLOWED_EXTENSIONS = new Set([
  "pdf", "png", "jpg", "jpeg", "gif", "webp", "txt", "csv",
  "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip",
]);

export async function uploadAttachmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    const memo = await getAccessibleMemo(memoId, user);

    if (memo.authorId !== user.id) {
      throw new AuthorizationError("Only the author can attach files to this memo.");
    }
    if (isTerminal(memo.status)) {
      throw new AuthorizationError("This memo is closed; attachments can no longer be added.");
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "Choose a file to upload." };
    }

    const maxBytes = Number(process.env.MAX_UPLOAD_BYTES || 4 * 1024 * 1024);
    if (file.size > maxBytes) {
      return {
        error: `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${(
          maxBytes /
          1024 /
          1024
        ).toFixed(0)} MB.`,
      };
    }

    // Both the declared type and the extension must be on the allowlist: the
    // browser-supplied MIME type alone is attacker-controlled.
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_MIME.has(file.type) || !ALLOWED_EXTENSIONS.has(extension)) {
      return { error: "That file type is not allowed." };
    }

    // Strip any directory components a crafted filename might carry.
    const safeName = file.name.replace(/[\\/]/g, "_").slice(0, 200);
    const bytes = Buffer.from(await file.arrayBuffer());

    await prisma.attachment.create({
      data: {
        organizationId: user.organizationId,
        memoId: memo.id,
        filename: safeName,
        mimeType: file.type,
        size: bytes.byteLength,
        data: bytes,
        uploadedById: user.id,
      },
    });

    await recordAudit({
      eventType: "ATTACHMENT_UPLOADED",
      description: `${safeName} attached to ${memo.memoNumber}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  return { success: "File attached." };
}

export async function deleteAttachmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const memoId = String(formData.get("memoId") ?? "");

  try {
    const user = await requireUserStrict();
    const memo = await getAccessibleMemo(memoId, user);
    const attachmentId = String(formData.get("attachmentId") ?? "");

    if (memo.authorId !== user.id) {
      throw new AuthorizationError("Only the author can remove attachments.");
    }
    if (isTerminal(memo.status)) {
      throw new AuthorizationError("This memo is closed; attachments can no longer be removed.");
    }

    // Scoped by memo and organization, so an id from another memo does nothing.
    const deleted = await prisma.attachment.deleteMany({
      where: { id: attachmentId, memoId: memo.id, organizationId: user.organizationId },
    });
    if (deleted.count === 0) throw new AuthorizationError("That attachment no longer exists.");

    await recordAudit({
      eventType: "ATTACHMENT_DELETED",
      description: `An attachment was removed from ${memo.memoNumber}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath(`/memos/${memoId}`);
  return { success: "Attachment removed." };
}
