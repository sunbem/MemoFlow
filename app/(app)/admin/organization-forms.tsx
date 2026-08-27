"use client";

import { useActionState } from "react";
import { updateOrganizationAction, uploadLogoAction } from "./actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { SectionTitle } from "@/components/page-header";

export function OrganizationForms({
  organization,
  hasLogo,
  organizationId,
}: {
  organization: { name: string; contactEmail: string; contactPhone: string; address: string };
  hasLogo: boolean;
  organizationId: string;
}) {
  const [detailsState, saveDetails] = useActionState(updateOrganizationAction, emptyFormState);
  const [logoState, saveLogo] = useActionState(uploadLogoAction, emptyFormState);

  useRefreshOnSuccess(detailsState);
  useRefreshOnSuccess(logoState);

  return (
    <div className="space-y-6">
      <section className="card p-6">
        <SectionTitle>Details</SectionTitle>

        <form action={saveDetails} className="space-y-4">
          {detailsState.error && <Alert tone="error">{detailsState.error}</Alert>}
          {detailsState.success && <Alert tone="success">{detailsState.success}</Alert>}

          <div>
            <label htmlFor="name" className="field-label">
              Organization name
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={120}
              defaultValue={detailsState.values?.name ?? organization.name}
              className="field-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="contactEmail" className="field-label">
                Contact email
              </label>
              <input
                id="contactEmail"
                name="contactEmail"
                type="email"
                defaultValue={detailsState.values?.contactEmail ?? organization.contactEmail}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="contactPhone" className="field-label">
                Contact phone
              </label>
              <input
                id="contactPhone"
                name="contactPhone"
                maxLength={40}
                defaultValue={detailsState.values?.contactPhone ?? organization.contactPhone}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="field-label">
              Address
            </label>
            <input
              id="address"
              name="address"
              maxLength={300}
              defaultValue={detailsState.values?.address ?? organization.address}
              className="field-input"
            />
          </div>

          <SubmitButton className="btn-primary" pendingLabel="Saving…">
            Save details
          </SubmitButton>
        </form>
      </section>

      <section className="card p-6">
        <SectionTitle>Logo</SectionTitle>

        <form action={saveLogo} className="space-y-4">
          {logoState.error && <Alert tone="error">{logoState.error}</Alert>}
          {logoState.success && <Alert tone="success">{logoState.success}</Alert>}

          {hasLogo && (
            <div className="flex items-center gap-4 rounded-lg border border-ink-200 p-4">
              {/* Served through an authorised route, like every other stored file. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/org-logo/${organizationId}`}
                alt="Organization logo"
                className="h-14 w-14 rounded-lg object-contain"
              />
              <p className="text-sm text-ink-500">Current logo</p>
            </div>
          )}

          <div>
            <label htmlFor="logo" className="field-label">
              {hasLogo ? "Replace logo" : "Upload logo"}
            </label>
            <input
              id="logo"
              name="logo"
              type="file"
              required
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="field-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink-700"
            />
            <p className="field-hint">PNG, JPEG, WebP or GIF, up to 1 MB.</p>
          </div>

          <SubmitButton className="btn-secondary" pendingLabel="Uploading…">
            Save logo
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
