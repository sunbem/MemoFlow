import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { OrganizationForms } from "./organization-forms";

export const metadata: Metadata = { title: "Organization" };

export default async function AdminOrganizationPage() {
  const user = await requireOrgAdmin();

  const organization = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      contactEmail: true,
      contactPhone: true,
      address: true,
      logoMime: true,
      memoSequence: true,
      createdAt: true,
    },
  });

  if (!organization) return null;

  return (
    <>
      <PageHeader
        title="Organization"
        description="Your tenant's identity and contact details. These appear on exported memos."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <OrganizationForms
          organization={{
            name: organization.name,
            contactEmail: organization.contactEmail ?? "",
            contactPhone: organization.contactPhone ?? "",
            address: organization.address ?? "",
          }}
          hasLogo={Boolean(organization.logoMime)}
          organizationId={organization.id}
        />

        <aside className="space-y-6">
          <section className="card p-5">
            <SectionTitle>Tenant</SectionTitle>
            <dl className="space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-500">Identifier</dt>
                <dd className="font-mono text-xs font-semibold text-ink-800">
                  {organization.slug}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-500">Memos issued</dt>
                <dd className="font-medium text-ink-800">{organization.memoSequence}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-500">Created</dt>
                <dd className="font-medium text-ink-800">
                  {formatDateTime(organization.createdAt)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 border-t border-ink-100 pt-3 text-xs text-ink-500">
              The identifier is fixed once memos have been numbered with it, so past reference
              numbers stay meaningful.
            </p>
          </section>

          <section className="card p-5">
            <SectionTitle>Isolation</SectionTitle>
            <p className="text-sm text-ink-600">
              Everything in this organization — users, departments, memos, files and audit records —
              is scoped to this tenant. No account outside it can read or act on any of it.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
