"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";

/**
 * Pulls fresh server-rendered content in after an action succeeds.
 *
 * `revalidatePath` in a server action marks the route stale but does not, on
 * its own, re-render the page the user is already looking at when the action
 * was dispatched through `useActionState`. Without this, approving a memo
 * updates the database while the screen still shows the old workflow state.
 */
export function useRefreshOnSuccess(state: FormState) {
  const router = useRouter();
  const lastSeen = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (state.success && state.success !== lastSeen.current) {
      lastSeen.current = state.success;
      router.refresh();
    }
  }, [state.success, router]);
}

export function SubmitButton({
  children,
  className = "btn-primary",
  pendingLabel,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    // A caller-supplied `disabled` must not re-enable the button mid-submit,
    // so the two conditions are combined rather than one overriding the other.
    <button type="submit" className={className} disabled={pending || disabled} {...rest}>
      {pending && (
        <span
          aria-hidden
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {pending ? (pendingLabel ?? "Working…") : children}
    </button>
  );
}

export function Alert({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: React.ReactNode;
}) {
  if (!children) return null;
  const classes = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-brand-200 bg-brand-50 text-brand-700",
  }[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border px-3.5 py-2.5 text-sm ${classes}`}
    >
      {children}
    </div>
  );
}
