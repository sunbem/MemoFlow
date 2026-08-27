"use client";

import { useActionState, useState } from "react";
import { saveDepartmentAction, toggleDepartmentAction } from "../actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { SectionTitle } from "@/components/page-header";

type Department = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  userCount: number;
  memoCount: number;
};

export function DepartmentManager({ departments }: { departments: Department[] }) {
  const [saveState, save] = useActionState(saveDepartmentAction, emptyFormState);
  const [toggleState, toggle] = useActionState(toggleDepartmentAction, emptyFormState);
  const [editing, setEditing] = useState<Department | null>(null);
  useRefreshOnSuccess(saveState);
  useRefreshOnSuccess(toggleState);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <section className="card h-fit p-6">
        <SectionTitle>{editing ? "Edit department" : "New department"}</SectionTitle>

        {/* Remounting on edit reloads the default values into the inputs. */}
        <form key={editing?.id ?? "new"} action={save} className="space-y-4">
          {saveState.error && <Alert tone="error">{saveState.error}</Alert>}
          {saveState.success && !editing && <Alert tone="success">{saveState.success}</Alert>}

          {editing && <input type="hidden" name="departmentId" value={editing.id} />}

          <div>
            <label htmlFor="name" className="field-label">
              Name
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={100}
              defaultValue={editing?.name ?? ""}
              className="field-input"
              placeholder="Finance"
            />
          </div>

          <div>
            <label htmlFor="description" className="field-label">
              Description <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              maxLength={300}
              defaultValue={editing?.description ?? ""}
              className="field-input resize-y"
            />
          </div>

          <div className="flex gap-2">
            <SubmitButton className="btn-primary" pendingLabel="Saving…">
              {editing ? "Save changes" : "Add department"}
            </SubmitButton>
            {editing && (
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        {toggleState.error && (
          <div className="mb-4">
            <Alert tone="error">{toggleState.error}</Alert>
          </div>
        )}

        <ul className="space-y-3">
          {departments.map((department) => (
            <li
              key={department.id}
              className={`card p-4 ${department.isActive ? "" : "border-dashed bg-ink-50/60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                    {department.name}
                    {!department.isActive && (
                      <span className="badge bg-ink-200 text-ink-600">Inactive</span>
                    )}
                  </p>
                  {department.description && (
                    <p className="mt-1 text-sm text-ink-500">{department.description}</p>
                  )}
                  <p className="mt-1.5 text-xs text-ink-400">
                    {department.userCount} user{department.userCount === 1 ? "" : "s"} ·{" "}
                    {department.memoCount} memo{department.memoCount === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(department)}
                    className="btn-secondary btn-sm"
                  >
                    Edit
                  </button>
                  <form action={toggle}>
                    <input type="hidden" name="departmentId" value={department.id} />
                    <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
                      {department.isActive ? "Deactivate" : "Reactivate"}
                    </SubmitButton>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
