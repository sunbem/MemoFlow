"use client";

import { useActionState, useState } from "react";
import { registerOrganizationAction } from "../actions";
import { Alert, SubmitButton } from "@/components/form";
import { emptyFormState } from "@/lib/forms";

export function RegisterForm() {
  const [state, action] = useActionState(registerOrganizationAction, emptyFormState);
  const [slug, setSlug] = useState(state.values?.slug ?? "");

  return (
    <form action={action} className="space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}

      <fieldset className="space-y-4">
        <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">
          Organization
        </legend>

        <div>
          <label htmlFor="organizationName" className="field-label">
            Organization name
          </label>
          <input
            id="organizationName"
            name="organizationName"
            required
            maxLength={120}
            defaultValue={state.values?.organizationName}
            className="field-input"
            placeholder="North South University"
          />
        </div>

        <div>
          <label htmlFor="slug" className="field-label">
            Organization identifier
          </label>
          <input
            id="slug"
            name="slug"
            required
            maxLength={10}
            value={slug}
            onChange={(e) => setSlug(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))}
            className="field-input font-mono uppercase"
            placeholder="NSU"
          />
          <p className="field-hint">
            2–10 letters or digits. Used as the memo number prefix, e.g.{" "}
            <span className="font-mono">{slug || "NSU"}-2026-0001</span>.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contactEmail" className="field-label">
              Contact email <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input
              id="contactEmail"
              name="contactEmail"
              type="email"
              defaultValue={state.values?.contactEmail}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="contactPhone" className="field-label">
              Contact phone <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input
              id="contactPhone"
              name="contactPhone"
              defaultValue={state.values?.contactPhone}
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label htmlFor="address" className="field-label">
            Address <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <input
            id="address"
            name="address"
            maxLength={300}
            defaultValue={state.values?.address}
            className="field-input"
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-ink-100 pt-5">
        <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">
          Administrator account
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="adminName" className="field-label">
              Full name
            </label>
            <input
              id="adminName"
              name="adminName"
              required
              maxLength={120}
              defaultValue={state.values?.adminName}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="adminDesignation" className="field-label">
              Designation <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input
              id="adminDesignation"
              name="adminDesignation"
              maxLength={120}
              defaultValue={state.values?.adminDesignation}
              className="field-input"
              placeholder="Registrar"
            />
          </div>
        </div>

        <div>
          <label htmlFor="adminEmail" className="field-label">
            Email address
          </label>
          <input
            id="adminEmail"
            name="adminEmail"
            type="email"
            autoComplete="username"
            required
            defaultValue={state.values?.adminEmail}
            className="field-input"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className="field-input"
            />
            <p className="field-hint">At least 8 characters, with upper, lower and a digit.</p>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="field-label">
              Confirm password
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className="field-input"
            />
          </div>
        </div>
      </fieldset>

      <SubmitButton className="btn-primary w-full" pendingLabel="Creating organization…">
        Create organization
      </SubmitButton>
    </form>
  );
}
