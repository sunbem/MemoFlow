import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <div className="card p-7">
      <h1 className="text-xl font-bold tracking-tight text-ink-900">Choose a new password</h1>
      <p className="mt-1 mb-6 text-sm text-ink-500">
        Resetting your password signs you out of every other device.
      </p>

      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          This page needs a reset link. Ask your administrator for one, or{" "}
          <Link href="/forgot-password" className="font-semibold underline">
            request a new link
          </Link>
          .
        </div>
      )}

      <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
        <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
