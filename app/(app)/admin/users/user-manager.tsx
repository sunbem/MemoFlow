"use client";

import { useActionState, useState } from "react";
import {
  createUserAction,
  resetUserPasswordAction,
  toggleUserActiveAction,
  updateUserAction,
} from "../actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { SectionTitle } from "@/components/page-header";
import { formatDateTime } from "@/lib/format";

type ManagedUser = {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  role: "ORG_ADMIN" | "USER";
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  departmentId: string | null;
  departmentName: string | null;
  memoCount: number;
};

export function UserManager({
  users,
  departments,
  currentUserId,
}: {
  users: ManagedUser[];
  departments: { id: string; name: string }[];
  currentUserId: string;
}) {
  const [createState, create] = useActionState(createUserAction, emptyFormState);
  const [updateState, update] = useActionState(updateUserAction, emptyFormState);
  const [toggleState, toggle] = useActionState(toggleUserActiveAction, emptyFormState);
  const [resetState, resetPassword] = useActionState(resetUserPasswordAction, emptyFormState);

  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [resetting, setResetting] = useState<ManagedUser | null>(null);

  useRefreshOnSuccess(createState);
  useRefreshOnSuccess(updateState);
  useRefreshOnSuccess(toggleState);
  useRefreshOnSuccess(resetState);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <section className="card h-fit p-6">
        <SectionTitle>{editing ? "Edit user" : "Add a user"}</SectionTitle>

        {editing ? (
          <form key={editing.id} action={update} className="space-y-4">
            {updateState.error && <Alert tone="error">{updateState.error}</Alert>}

            <input type="hidden" name="userId" value={editing.id} />

            <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-600">{editing.email}</p>

            <div>
              <label htmlFor="edit-name" className="field-label">
                Full name
              </label>
              <input
                id="edit-name"
                name="name"
                required
                maxLength={120}
                defaultValue={editing.name}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="edit-designation" className="field-label">
                Designation
              </label>
              <input
                id="edit-designation"
                name="designation"
                maxLength={120}
                defaultValue={editing.designation ?? ""}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="edit-departmentId" className="field-label">
                Department
              </label>
              <select
                id="edit-departmentId"
                name="departmentId"
                defaultValue={editing.departmentId ?? ""}
                className="field-input"
              >
                <option value="">Not assigned</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-role" className="field-label">
                Role
              </label>
              <select
                id="edit-role"
                name="role"
                defaultValue={editing.role}
                className="field-input"
              >
                <option value="USER">Regular user</option>
                <option value="ORG_ADMIN">Organization administrator</option>
              </select>
            </div>

            <div className="flex gap-2">
              <SubmitButton className="btn-primary" pendingLabel="Saving…">
                Save changes
              </SubmitButton>
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <form action={create} className="space-y-4">
            {createState.error && <Alert tone="error">{createState.error}</Alert>}
            {createState.success && <Alert tone="success">{createState.success}</Alert>}

            <div>
              <label htmlFor="name" className="field-label">
                Full name
              </label>
              <input
                id="name"
                name="name"
                required
                maxLength={120}
                defaultValue={createState.values?.name}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="email" className="field-label">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                defaultValue={createState.values?.email}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="designation" className="field-label">
                Designation <span className="font-normal text-ink-400">(optional)</span>
              </label>
              <input
                id="designation"
                name="designation"
                maxLength={120}
                defaultValue={createState.values?.designation}
                className="field-input"
                placeholder="Finance Manager"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="departmentId" className="field-label">
                  Department
                </label>
                <select
                  id="departmentId"
                  name="departmentId"
                  defaultValue={createState.values?.departmentId ?? ""}
                  className="field-input"
                >
                  <option value="">Not assigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="role" className="field-label">
                  Role
                </label>
                <select
                  id="role"
                  name="role"
                  defaultValue={createState.values?.role ?? "USER"}
                  className="field-input"
                >
                  <option value="USER">Regular user</option>
                  <option value="ORG_ADMIN">Organization administrator</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="password" className="field-label">
                Temporary password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                className="field-input"
              />
              <p className="field-hint">
                8+ characters with upper, lower and a digit. Share it privately and ask them to
                change it after signing in.
              </p>
            </div>

            <SubmitButton className="btn-primary" pendingLabel="Creating…">
              Create user
            </SubmitButton>
          </form>
        )}
      </section>

      <section>
        {toggleState.error && (
          <div className="mb-4">
            <Alert tone="error">{toggleState.error}</Alert>
          </div>
        )}
        {resetState.error && (
          <div className="mb-4">
            <Alert tone="error">{resetState.error}</Alert>
          </div>
        )}
        {resetState.success && (
          <div className="mb-4">
            <Alert tone="success">{resetState.success}</Alert>
          </div>
        )}

        <ul className="space-y-3">
          {users.map((managed) => (
            <li
              key={managed.id}
              className={`card p-4 ${managed.isActive ? "" : "border-dashed bg-ink-50/60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
                    {managed.name}
                    {managed.role === "ORG_ADMIN" && (
                      <span className="badge bg-brand-100 text-brand-700">Administrator</span>
                    )}
                    {!managed.isActive && (
                      <span className="badge bg-ink-200 text-ink-600">Deactivated</span>
                    )}
                    {managed.id === currentUserId && (
                      <span className="badge bg-ink-100 text-ink-500">You</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-500">{managed.email}</p>
                  <p className="mt-1 text-xs text-ink-400">
                    {managed.designation || "No designation"} ·{" "}
                    {managed.departmentName || "No department"} · {managed.memoCount} memo
                    {managed.memoCount === 1 ? "" : "s"} · last sign-in{" "}
                    {formatDateTime(managed.lastLoginAt)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(managed);
                      setResetting(null);
                    }}
                    className="btn-secondary btn-sm"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetting(resetting?.id === managed.id ? null : managed)}
                    className="btn-secondary btn-sm"
                  >
                    Reset password
                  </button>
                  {managed.id !== currentUserId && (
                    <form action={toggle}>
                      <input type="hidden" name="userId" value={managed.id} />
                      <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
                        {managed.isActive ? "Deactivate" : "Reactivate"}
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </div>

              {resetting?.id === managed.id && (
                <form
                  action={resetPassword}
                  className="mt-4 flex flex-wrap items-end gap-3 border-t border-ink-100 pt-4"
                >
                  <input type="hidden" name="userId" value={managed.id} />
                  <div className="min-w-[220px] flex-1">
                    <label htmlFor={`pw-${managed.id}`} className="field-label">
                      New password for {managed.name}
                    </label>
                    <input
                      id={`pw-${managed.id}`}
                      name="newPassword"
                      type="password"
                      required
                      minLength={8}
                      className="field-input"
                    />
                  </div>
                  <SubmitButton className="btn-primary btn-sm" pendingLabel="Resetting…">
                    Set password
                  </SubmitButton>
                  <button
                    type="button"
                    onClick={() => setResetting(null)}
                    className="btn-secondary btn-sm"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
