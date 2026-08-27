"use client";

import { useActionState, useRef } from "react";
import { deleteAttachmentAction, uploadAttachmentAction } from "@/app/(app)/memos/actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { formatBytes, formatDateTime } from "@/lib/format";

type AttachmentRow = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { id: string; name: string };
};

export function AttachmentPanel({
  memoId,
  attachments,
  canManage,
}: {
  memoId: string;
  attachments: AttachmentRow[];
  canManage: boolean;
}) {
  const [uploadState, upload] = useActionState(uploadAttachmentAction, emptyFormState);
  const [deleteState, remove] = useActionState(deleteAttachmentAction, emptyFormState);
  const formRef = useRef<HTMLFormElement>(null);
  useRefreshOnSuccess(uploadState);
  useRefreshOnSuccess(deleteState);

  return (
    <div className="space-y-4">
      {attachments.length === 0 ? (
        <p className="text-sm text-ink-500">No files attached.</p>
      ) : (
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-200">
          {attachments.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-3.5 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-500">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-4 w-4">
                  <path d="M6 3h9l4 4v14H6z" strokeLinejoin="round" />
                  <path d="M15 3v5h4" strokeLinejoin="round" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                {/* Downloads go through an authorised route, never a public URL. */}
                <a
                  href={`/api/attachments/${file.id}`}
                  className="block truncate text-sm font-semibold text-ink-900 hover:text-brand-600 hover:underline"
                >
                  {file.filename}
                </a>
                <p className="text-xs text-ink-400">
                  {formatBytes(file.size)} · {file.uploadedBy.name} ·{" "}
                  {formatDateTime(file.createdAt)}
                </p>
              </div>
              {canManage && (
                <form action={remove}>
                  <input type="hidden" name="memoId" value={memoId} />
                  <input type="hidden" name="attachmentId" value={file.id} />
                  <SubmitButton className="btn-secondary btn-sm" pendingLabel="Removing…">
                    Remove
                  </SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {deleteState.error && <Alert tone="error">{deleteState.error}</Alert>}

      {canManage && (
        <form
          ref={formRef}
          action={async (formData) => {
            await upload(formData);
            formRef.current?.reset();
          }}
          className="space-y-3 border-t border-ink-100 pt-4"
        >
          <input type="hidden" name="memoId" value={memoId} />

          {uploadState.error && <Alert tone="error">{uploadState.error}</Alert>}

          <div>
            <label htmlFor="file" className="field-label">
              Attach a file
            </label>
            <input
              id="file"
              name="file"
              type="file"
              required
              accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
              className="field-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink-700"
            />
            <p className="field-hint">
              Up to 4 MB. PDF, images, text, Office documents and ZIP archives.
            </p>
          </div>

          <SubmitButton className="btn-secondary" pendingLabel="Uploading…">
            Upload
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
