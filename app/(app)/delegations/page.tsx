import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { DelegationForm, RevokeButton } from "./delegation-forms";

export const metadata: Metadata = { title: "Delegation" };

export default async function DelegationsPage() {
  const user = await requireUser();
  const now = new Date();

  const [colleagues, given, received] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true, id: { not: user.id } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, designation: true },
    }),
    prisma.delegation.findMany({
      where: { delegatorId: user.id, organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      include: { delegate: { select: { name: true, designation: true } } },
    }),
    prisma.delegation.findMany({
      where: { delegateId: user.id, organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      include: { delegator: { select: { name: true, designation: true } } },
    }),
  ]);

  const isLive = (d: { isActive: boolean; startDate: Date; endDate: Date }) =>
    d.isActive && d.startDate <= now && d.endDate >= now;

  return (
    <>
      <PageHeader
        title="Delegation"
        description="Let a colleague act on your workflow steps while you are away. Every action records both names."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <section className="card p-6">
          <SectionTitle>Delegate your authority</SectionTitle>
          <DelegationForm colleagues={colleagues} />
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <SectionTitle>Delegations you have given</SectionTitle>
            {given.length === 0 ? (
              <p className="text-sm text-ink-500">You have not delegated to anyone.</p>
            ) : (
              <ul className="space-y-3">
                {given.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-ink-200 p-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900">
                        {d.delegate.name}
                        {d.delegate.designation && (
                          <span className="font-normal text-ink-500"> · {d.delegate.designation}</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-500">
                        {formatDate(d.startDate)} — {formatDate(d.endDate)}
                      </p>
                      {d.reason && <p className="mt-1.5 text-sm text-ink-600">{d.reason}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`badge ${
                          isLive(d)
                            ? "bg-emerald-100 text-emerald-700"
                            : d.isActive
                              ? "bg-ink-100 text-ink-600"
                              : "bg-ink-200 text-ink-500"
                        }`}
                      >
                        {isLive(d)
                          ? "Active now"
                          : !d.isActive
                            ? "Revoked"
                            : d.startDate > now
                              ? "Scheduled"
                              : "Expired"}
                      </span>
                      {d.isActive && <RevokeButton delegationId={d.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-6">
            <SectionTitle>Delegations you have received</SectionTitle>
            {received.length === 0 ? (
              <p className="text-sm text-ink-500">Nobody has delegated to you.</p>
            ) : (
              <ul className="space-y-3">
                {received.map((d) => (
                  <li key={d.id} className="rounded-xl border border-ink-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink-900">
                          {d.delegator.name}
                          {d.delegator.designation && (
                            <span className="font-normal text-ink-500">
                              {" "}
                              · {d.delegator.designation}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-500">
                          {formatDate(d.startDate)} — {formatDate(d.endDate)}
                        </p>
                        {d.reason && <p className="mt-1.5 text-sm text-ink-600">{d.reason}</p>}
                      </div>
                      <span
                        className={`badge shrink-0 ${
                          isLive(d) ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-600"
                        }`}
                      >
                        {isLive(d) ? "You can act now" : !d.isActive ? "Revoked" : "Not active"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
