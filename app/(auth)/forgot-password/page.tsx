import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./forgot-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <div className="card p-7">
      <h1 className="text-xl font-bold tracking-tight text-ink-900">Forgot your password?</h1>
      <p className="mt-1 mb-6 text-sm text-ink-500">
        Enter your email address and a single-use reset link will be issued to your
        organization&rsquo;s administrators, who can pass it on to you.
      </p>

      <ForgotPasswordForm />

      <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
        <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
