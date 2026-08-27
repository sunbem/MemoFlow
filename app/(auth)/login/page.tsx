import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  // Already signed in — no reason to show the form again.
  if (await getSessionUser()) redirect("/dashboard");

  return (
    <div className="card p-7">
      <h1 className="text-xl font-bold tracking-tight text-ink-900">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-ink-500">
        Access your organization&rsquo;s memos and approvals.
      </p>

      <LoginForm />

      <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
        Setting up a new organization?{" "}
        <Link href="/register" className="font-semibold text-brand-600 hover:text-brand-700">
          Register here
        </Link>
      </p>
    </div>
  );
}
