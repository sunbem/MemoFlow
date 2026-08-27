import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AuthorizationError } from "@/lib/auth";
import { activeDelegatorIdsFor } from "@/lib/delegation";
import { getAccessibleMemo } from "@/lib/tenant";
import { renderMarkdown } from "@/lib/markdown";
import { formatDateTime } from "@/lib/format";
import { isEditable, isTerminal } from "@/lib/workflow";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { MemoTimeline } from "@/components/memo-timeline";
import { WorkflowSequence } from "@/components/workflow-sequence";
import { WorkflowActions } from "@/components/workflow-actions";
import { CommentThread } from "@/components/comment-thread";
import { AttachmentPanel } from "@/components/attachment-panel";
import { WorkflowBuilder } from "@/components/workflow-builder";
import { MemoDangerActions } from "./danger-actions";

export const metadata: Metadata = { title: "Memo" };

export default async function MemoDetailPage({ params, searchParams }: PageProps<"/memos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;

  let memo;
  try {
    memo = await getAccessibleMemo(id, user);
  } catch (error) {
    // An id the caller may not see is indistinguishable from one that does not
    // exist, so both render the same 404 (spec section 21.13).
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  const delegatorIds = await activeDelegatorIdsFor(user);
  const actingIds = [user.id, ...delegatorIds];

  const activeStep = memo.workflowSteps.find((s) => s.status === "ACTIVE");
  const canActNow = activeStep ? actingIds.includes(activeStep.assigneeId) : false;
  const actingOnBehalfOf =
    activeStep && activeStep.assigneeId !== user.id
      ? (memo.workflowSteps.find((s) => s.id === activeStep.id)?.assignee.name ?? null)
      : null;

  const isAuthor = memo.authorId === user.id;
  const editable = isAuthor && isEditable(memo.status);
  const closed = isTerminal(memo.status);

  // Participants and the author can comment; a completed memo is read-only to
  // ordinary users (spec section 4.3).
  const isParticipant = memo.workflowSteps.some((s) => actingIds.includes(s.assigneeId));
  const canComment = (isAuthor || isParticipant) && !closed && memo.status !== "DRAFT";

  const showSubmitPanel = isAuthor && isEditable(memo.status);

  const [users, templates] = showSubmitPanel
    ? await Promise.all([
        prisma.user.findMany({
          where: { organizationId: user.organizationId, isActive: true, id: { not: user.id } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            designation: true,
            department: { select: { name: true } },
          },
        }),
        prisma.workflowTemplate.findMany({
          where: { organizationId: user.organizationId, isActive: true },
          orderBy: { name: "asc" },
          include: { steps: { orderBy: { position: "asc" } } },
        }),
      ])
    : [[], []];

  const bodyHtml = renderMarkdown(memo.body);

  return (
    <>
      <div className="mb-1 flex items-center gap-2 text-xs text-ink-400 no-print">
        <Link href="/memos" className="hover:text-ink-600">
          Memos
        </Link>
        <span aria-hidden>/</span>
        <span className="font-mono">{memo.memoNumber}</span>
      </div>

      <PageHeader
        title={memo.subject}
        actions={
          <>
            <a href={`/api/memos/${memo.id}/pdf`} className="btn-secondary no-print">
              Export PDF
            </a>
            {editable && (
              <Link href={`/memos/${memo.id}/edit`} className="btn-secondary no-print">
                Edit
              </Link>
            )}
          </>
        }
      />

      {query.submitted === "1" && (
        <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          Memo submitted. It is now with the first participant in the sequence.
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <StatusBadge status={memo.status} />
        <PriorityBadge priority={memo.priority} />
        <span className="font-mono text-xs text-ink-500">{memo.memoNumber}</span>
        {memo.versionNumber > 1 && (
          <span className="badge bg-ink-100 text-ink-600">Version {memo.versionNumber}</span>
        )}
      </div>

      {activeStep && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            canActNow
              ? "border-brand-300 bg-brand-50 text-brand-800"
              : "border-ink-200 bg-white text-ink-600"
          }`}
        >
          <span className="font-semibold">Current step:</span> waiting on{" "}
          <span className="font-semibold">{activeStep.assignee.name}</span> to{" "}
          {activeStep.stepType === "REVIEW" ? "complete a review" : "approve or reject"}.
          {canActNow && " That is you."}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            <dl className="mb-6 grid gap-x-6 gap-y-3 border-b border-ink-100 pb-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Meta label="Author" value={memo.author.name} sub={memo.author.designation} />
              <Meta label="Department" value={memo.department?.name ?? "—"} />
              <Meta label="Category" value={memo.category?.name ?? "—"} />
              <Meta label="Created" value={formatDateTime(memo.createdAt)} />
              <Meta label="Submitted" value={formatDateTime(memo.submittedAt)} />
              <Meta
                label={memo.status === "REJECTED" ? "Rejected" : "Completed"}
                value={formatDateTime(memo.completedAt)}
              />
            </dl>

            <div className="memo-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
          </section>

          {canActNow && activeStep && (
            <div className="no-print">
              <WorkflowActions
                memoId={memo.id}
                stepType={activeStep.stepType}
                onBehalfOf={actingOnBehalfOf}
              />
            </div>
          )}

          {showSubmitPanel && (
            <section className="card p-6 no-print">
              <SectionTitle>
                {memo.submissionCount > 0 ? "Revise and resubmit" : "Define the workflow and submit"}
              </SectionTitle>
              <p className="mb-5 text-sm text-ink-500">
                Choose the ordered sequence of people this memo must pass through. It moves to each
                participant in turn, and only the participant whose turn it is can act.
              </p>
              <WorkflowBuilder
                memoId={memo.id}
                isResubmission={memo.submissionCount > 0}
                users={users.map((u) => ({
                  id: u.id,
                  name: u.name,
                  designation: u.designation,
                  departmentName: u.department?.name ?? null,
                }))}
                templates={templates.map((t) => ({
                  id: t.id,
                  name: t.name,
                  description: t.description,
                  steps: t.steps.map((s) => ({ label: s.label, stepType: s.stepType })),
                }))}
                initialRows={
                  memo.workflowSteps.length > 0
                    ? memo.workflowSteps.map((s) => ({
                        userId: s.assigneeId,
                        stepType: s.stepType,
                        label: s.label ?? "",
                      }))
                    : undefined
                }
              />
            </section>
          )}

          <section className="card p-6">
            <SectionTitle>Comments and discussion</SectionTitle>
            <CommentThread memoId={memo.id} comments={memo.comments} canComment={canComment} />
          </section>

          <section className="card p-6">
            <SectionTitle>Activity timeline</SectionTitle>
            <MemoTimeline memo={memo} />
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-5">
            <SectionTitle>Workflow sequence</SectionTitle>
            <WorkflowSequence memo={memo} />
          </section>

          <section className="card p-5">
            <SectionTitle>Attachments</SectionTitle>
            <AttachmentPanel
              memoId={memo.id}
              attachments={memo.attachments}
              canManage={isAuthor && !closed}
            />
          </section>

          {memo.versions.length > 1 && (
            <section className="card p-5">
              <SectionTitle>Version history</SectionTitle>
              <ul className="space-y-2.5 text-sm">
                {memo.versions.map((version) => (
                  <li
                    key={version.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-ink-200 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-800">Version {version.versionNumber}</p>
                      <p className="truncate text-xs text-ink-500">{version.subject}</p>
                      <p className="mt-0.5 text-[11px] text-ink-400">
                        {version.editedBy.name} · {formatDateTime(version.createdAt)}
                      </p>
                    </div>
                    {version.versionNumber === memo.versionNumber && (
                      <span className="badge shrink-0 bg-brand-100 text-brand-700">Current</span>
                    )}
                  </li>
                ))}
              </ul>
              <Link
                href={`/memos/${memo.id}/versions`}
                className="btn-secondary btn-sm mt-3 w-full no-print"
              >
                Compare versions
              </Link>
            </section>
          )}

          {(isAuthor || user.role === "ORG_ADMIN") && (
            <div className="no-print">
              <MemoDangerActions
                memoId={memo.id}
                status={memo.status}
                canDelete={isAuthor && memo.status === "DRAFT"}
                canCancel={!closed && memo.status !== "DRAFT"}
              />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function Meta({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-ink-800">{value}</dd>
      {sub && <dd className="text-xs text-ink-500">{sub}</dd>}
    </div>
  );
}
