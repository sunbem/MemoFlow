import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Register an organization" };

export default async function RegisterPage() {
  if (await getSessionUser()) redirect("/dashboard");

  return (
    <div className="card p-7">
      <h1 className="text-xl font-bold tracking-tight text-ink-900">Register an organization</h1>
      <p className="mt-1 mb-6 text-sm text-ink-500">
        This creates a new, fully isolated tenant and makes you its administrator. Departments,
        memo categories and workflow templates are set up for you.
      </p>

      <RegisterForm />

      <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Sign in
        </Link>
      </p>
    </div>
  );
}
