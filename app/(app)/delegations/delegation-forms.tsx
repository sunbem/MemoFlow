"use client";

import { useActionState } from "react";
import { createDelegationAction, revokeDelegationAction } from "./actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";

export function DelegationForm({
  colleagues,
}: {
  colleagues: { id: string; name: string; designation: string | null }[];
}) {
  const [state, action] = useActionState(createDelegationAction, emptyFormState);
  useRefreshOnSuccess(state);
  const today = new Date().toISOString().slice(0, 10);

  if (colleagues.length === 0) {
    return (
      <p className="text-sm text-ink-500">
        There is nobody else in your organization to delegate to yet.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}

      <div>
        <label htmlFor="delegateId" className="field-label">
          Delegate to
        </label>
        <select id="delegateId" name="delegateId" required className="field-input">
          <option value="">Choose a colleague…</option>
          {colleagues.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.designation ? ` — ${c.designation}` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startDate" className="field-label">
            Start date
          </label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            required
            defaultValue={today}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="endDate" className="field-label">
            End date
          </label>
          <input id="endDate" name="endDate" type="date" required className="field-input" />
        </div>
      </div>

      <div>
        <label htmlFor="reason" className="field-label">
          Reason <span className="font-normal text-ink-400">(optional)</span>
        </label>
        <input
          id="reason"
          name="reason"
          maxLength={300}
          className="field-input"
          placeholder="Annual leave"
        />
      </div>

      <SubmitButton className="btn-primary w-full" pendingLabel="Creating…">
        Create delegation
      </SubmitButton>
    </form>
  );
}

export function RevokeButton({ delegationId }: { delegationId: string }) {
  const [state, action] = useActionState(revokeDelegationAction, emptyFormState);
  useRefreshOnSuccess(state);

  return (
    <form action={action}>
      <input type="hidden" name="delegationId" value={delegationId} />
      <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
        Revoke
      </SubmitButton>
    </form>
  );
}
