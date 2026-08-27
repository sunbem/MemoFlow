"use client";

import { useActionState } from "react";
import { changePasswordAction, updateProfileAction } from "./actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { SectionTitle } from "@/components/page-header";

export function ProfileForms({ name, designation }: { name: string; designation: string }) {
  const [profileState, saveProfile] = useActionState(updateProfileAction, emptyFormState);
  const [passwordState, changePassword] = useActionState(changePasswordAction, emptyFormState);

  useRefreshOnSuccess(profileState);

  return (
    <div className="space-y-6">
      <section className="card p-6">
        <SectionTitle>Personal details</SectionTitle>

        <form action={saveProfile} className="space-y-4">
          {profileState.error && <Alert tone="error">{profileState.error}</Alert>}
          {profileState.success && <Alert tone="success">{profileState.success}</Alert>}

          <div>
            <label htmlFor="name" className="field-label">
              Full name
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={120}
              defaultValue={profileState.values?.name ?? name}
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="designation" className="field-label">
              Designation
            </label>
            <input
              id="designation"
              name="designation"
              maxLength={120}
              defaultValue={profileState.values?.designation ?? designation}
              className="field-input"
              placeholder="Assistant Registrar"
            />
            <p className="field-hint">Shown next to your name on memos and approvals.</p>
          </div>

          <SubmitButton className="btn-primary" pendingLabel="Saving…">
            Save profile
          </SubmitButton>
        </form>
      </section>

      <section className="card p-6">
        <SectionTitle>Change password</SectionTitle>

        <form action={changePassword} className="space-y-4">
          {passwordState.error && <Alert tone="error">{passwordState.error}</Alert>}
          {passwordState.success && <Alert tone="success">{passwordState.success}</Alert>}

          <div>
            <label htmlFor="currentPassword" className="field-label">
              Current password
            </label>
            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              className="field-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="newPassword" className="field-label">
                New password
              </label>
              <input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="field-input"
              />
              <p className="field-hint">8+ characters, upper, lower and a digit.</p>
            </div>
            <div>
              <label htmlFor="confirmPassword" className="field-label">
                Confirm new password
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

          <SubmitButton className="btn-primary" pendingLabel="Changing…">
            Change password
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
