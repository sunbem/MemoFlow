import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthorizationError, requireUser } from "@/lib/auth";
import { getAccessibleMemo } from "@/lib/tenant";
import { renderMarkdown } from "@/lib/markdown";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Version history" };

export default async function VersionsPage({ params }: PageProps<"/memos/[id]/versions">) {
  const user = await requireUser();
  const { id } = await params;

  let memo;
  try {
    memo = await getAccessibleMemo(id, user);
  } catch (error) {
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  return (
    <>
      <PageHeader
        title="Version history"
        description={`${memo.memoNumber} — every revision that was submitted is kept, so no reviewed version is ever overwritten.`}
        actions={
          <Link href={`/memos/${memo.id}`} className="btn-secondary">
            Back to memo
          </Link>
        }
      />

      <div className="space-y-5">
        {memo.versions.map((version) => (
          <section key={version.id} className="card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-ink-900">
                  Version {version.versionNumber}
                  {version.versionNumber === memo.versionNumber && (
                    <span className="badge ml-2 bg-brand-100 text-brand-700">Current</span>
                  )}
                </h2>
                <p className="mt-0.5 text-xs text-ink-500">
                  {version.editedBy.name} · {formatDateTime(version.createdAt)}
                  {version.submissionNumber > 0
                    ? ` · submitted in round ${version.submissionNumber}`
                    : " · never submitted"}
                </p>
              </div>
            </div>

            <p className="mb-3 text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-ink-400">
                Subject
              </span>
              <br />
              <span className="font-semibold text-ink-800">{version.subject}</span>
            </p>

            <div
              className="memo-body"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(version.body) }}
            />
          </section>
        ))}
      </div>
    </>
  );
}
