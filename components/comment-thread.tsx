"use client";

import { useActionState, useRef } from "react";
import { addCommentAction } from "@/app/(app)/memos/actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import type { CommentType } from "@/lib/generated/prisma/enums";

type CommentRow = {
  id: string;
  body: string;
  type: CommentType;
  createdAt: Date;
  author: { id: string; name: string; designation: string | null };
  onBehalfOf: { id: string; name: string } | null;
};

// Approval notes, rejection reasons and change requests are visually distinct
// from ordinary discussion (spec section 8).
const TYPE_META: Record<CommentType, { label: string; className: string }> = {
  GENERAL: { label: "Comment", className: "border-ink-200 bg-white" },
  APPROVAL: { label: "Approval note", className: "border-emerald-200 bg-emerald-50/70" },
  REJECTION: { label: "Rejection reason", className: "border-red-200 bg-red-50/70" },
  CHANGE_REQUEST: { label: "Change request", className: "border-orange-200 bg-orange-50/70" },
};

const TYPE_BADGE: Record<CommentType, string> = {
  GENERAL: "bg-ink-100 text-ink-600",
  APPROVAL: "bg-emerald-100 text-emerald-700",
  REJECTION: "bg-red-100 text-red-700",
  CHANGE_REQUEST: "bg-orange-100 text-orange-700",
};

export function CommentThread({
  memoId,
  comments,
  canComment,
}: {
  memoId: string;
  comments: CommentRow[];
  canComment: boolean;
}) {
  const [state, action] = useActionState(addCommentAction, emptyFormState);
  const formRef = useRef<HTMLFormElement>(null);
  useRefreshOnSuccess(state);

  return (
    <div className="space-y-4">
      {comments.length === 0 ? (
        <p className="text-sm text-ink-500">No comments yet.</p>
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const meta = TYPE_META[comment.type];
            return (
              <li key={comment.id} className={`rounded-xl border p-4 ${meta.className}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-200 text-[11px] font-bold text-ink-700">
                      {comment.author.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink-900">
                        {comment.author.name}
                        {comment.onBehalfOf && (
                          <span className="font-normal text-ink-500">
                            {" "}
                            on behalf of {comment.onBehalfOf.name}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-400">
                        {comment.author.designation || "Member"} ·{" "}
                        {formatDateTime(comment.createdAt)}
                      </p>
                    </div>
                  </div>
                  <span className={`badge ${TYPE_BADGE[comment.type]}`}>{meta.label}</span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm text-ink-700">{comment.body}</p>
              </li>
            );
          })}
        </ul>
      )}

      {canComment && (
        <form
          ref={formRef}
          action={async (formData) => {
            await action(formData);
            formRef.current?.reset();
          }}
          className="space-y-3 border-t border-ink-100 pt-4"
        >
          <input type="hidden" name="memoId" value={memoId} />

          {state.error && <Alert tone="error">{state.error}</Alert>}

          <div>
            <label htmlFor="body" className="field-label">
              Add a comment
            </label>
            <textarea
              id="body"
              name="body"
              rows={3}
              required
              maxLength={2000}
              className="field-input resize-y"
              placeholder="Share context with the other participants…"
            />
            <p className="field-hint">
              Comments become part of the permanent record and cannot be edited or deleted.
            </p>
          </div>

          <SubmitButton className="btn-secondary" pendingLabel="Posting…">
            Post comment
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
