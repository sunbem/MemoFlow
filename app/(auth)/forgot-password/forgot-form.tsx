"use client";

import { useActionState } from "react";
import { forgotPasswordAction } from "../actions";
import { Alert, SubmitButton } from "@/components/form";
import { emptyFormState } from "@/lib/forms";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, emptyFormState);

  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}

      <div>
        <label htmlFor="email" className="field-label">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="field-input"
        />
      </div>

      <SubmitButton className="btn-primary w-full" pendingLabel="Requesting…">
        Request reset link
      </SubmitButton>
    </form>
  );
}
