"use client";

import { useActionState } from "react";
import { SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState, type FormState } from "@/lib/forms";

export function NotificationRow({
  notificationId,
  action,
}: {
  notificationId: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, emptyFormState);
  useRefreshOnSuccess(state);

  return (
    <form action={formAction} className="shrink-0">
      <input type="hidden" name="notificationId" value={notificationId} />
      <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
        Mark read
      </SubmitButton>
    </form>
  );
}
