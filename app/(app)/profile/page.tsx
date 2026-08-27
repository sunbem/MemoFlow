import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { ProfileForms } from "./profile-forms";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();

  const [record, sessionCount, memoCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { createdAt: true, lastLoginAt: true, isActive: true, email: true },
    }),
    prisma.session.count({ where: { userId: user.id } }),
    prisma.memo.count({ where: { authorId: user.id } }),
  ]);

  return (
    <>
      <PageHeader title="Your profile" description="Your account details and password." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ProfileForms name={user.name} designation={user.designation ?? ""} />

        <aside className="space-y-6">
          <section className="card p-5">
            <SectionTitle>Account</SectionTitle>
            <dl className="space-y-3 text-sm">
              <Row label="Email" value={user.email} />
              <Row label="Organization" value={user.organizationName} />
              <Row label="Organization ID" value={user.organizationSlug} mono />
              <Row label="Department" value={user.departmentName ?? "Not assigned"} />
              <Row
                label="Role"
                value={user.role === "ORG_ADMIN" ? "Organization administrator" : "Regular user"}
              />
              <Row label="Status" value={record?.isActive ? "Active" : "Deactivated"} />
              <Row label="Member since" value={formatDateTime(record?.createdAt)} />
              <Row label="Last sign-in" value={formatDateTime(record?.lastLoginAt)} />
            </dl>
            <p className="mt-4 border-t border-ink-100 pt-3 text-xs text-ink-500">
              Your name and designation are yours to change. Email, role and department are managed
              by an organization administrator.
            </p>
          </section>

          <section className="card p-5">
            <SectionTitle>At a glance</SectionTitle>
            <dl className="space-y-3 text-sm">
              <Row label="Memos authored" value={String(memoCount)} />
              <Row label="Active sessions" value={String(sessionCount)} />
            </dl>
          </section>
        </aside>
      </div>
    </>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className={`text-right font-medium text-ink-800 ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
