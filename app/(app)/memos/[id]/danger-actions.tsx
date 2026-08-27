"use client";

import { useActionState } from "react";
import { cancelMemoAction, deleteDraftAction } from "../actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import type { MemoStatus } from "@/lib/generated/prisma/enums";

/**
 * Destructive controls, kept apart from the everyday actions. Both operations
 * are re-authorised on the server; this component only decides what to render.
 */
export function MemoDangerActions({
  memoId,
  status,
  canDelete,
  canCancel,
}: {
  memoId: string;
  status: MemoStatus;
  canDelete: boolean;
  canCancel: boolean;
}) {
  const [cancelState, cancel] = useActionState(cancelMemoAction, emptyFormState);
  const [deleteState, remove] = useActionState(deleteDraftAction, emptyFormState);
  useRefreshOnSuccess(cancelState);

  if (!canDelete && !canCancel) return null;

  return (
    <section className="card border-red-200 p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-red-700">Danger zone</h2>

      {cancelState.error && (
        <div className="mt-3">
          <Alert tone="error">{cancelState.error}</Alert>
        </div>
      )}
      {deleteState.error && (
        <div className="mt-3">
          <Alert tone="error">{deleteState.error}</Alert>
        </div>
      )}
      {cancelState.success && (
        <div className="mt-3">
          <Alert tone="success">{cancelState.success}</Alert>
        </div>
      )}

      {canCancel && (
        <form
          action={cancel}
          className="mt-4"
          onSubmit={(e) => {
            if (!confirm("Cancel this memo? The workflow stops and cannot be resumed.")) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="memoId" value={memoId} />
          <p className="mb-2 text-sm text-ink-600">
            Cancelling stops the workflow. The memo and its history stay on record.
          </p>
          <SubmitButton className="btn-secondary btn-sm" pendingLabel="Cancelling…">
            Cancel memo
          </SubmitButton>
        </form>
      )}

      {canDelete && (
        <form
          action={remove}
          className="mt-4 border-t border-ink-100 pt-4"
          onSubmit={(e) => {
            if (!confirm("Delete this draft permanently? This cannot be undone.")) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="memoId" value={memoId} />
          <p className="mb-2 text-sm text-ink-600">
            This draft has never entered a workflow, so it can be deleted outright.
          </p>
          <SubmitButton className="btn-danger btn-sm" pendingLabel="Deleting…">
            Delete draft
          </SubmitButton>
        </form>
      )}

      {status === "DRAFT" && !canDelete && (
        <p className="mt-3 text-xs text-ink-500">Only the author can delete this draft.</p>
      )}
    </section>
  );
}
