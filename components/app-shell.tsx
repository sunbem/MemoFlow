"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { SessionUser } from "@/lib/session";

type NavItem = { href: string; label: string; badge?: number };

const ICONS: Record<string, React.ReactNode> = {
  "/dashboard": <PathIcon d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />,
  "/inbox": <PathIcon d="M3 13h5l2 3h4l2-3h5M4 5h16l1 8v6H3v-6z" />,
  "/memos": <PathIcon d="M6 3h9l4 4v14H6zM15 3v5h4" />,
  "/completed": <PathIcon d="m4 12 5 5L20 6" />,
  "/search": <PathIcon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4.2-4.2" />,
  "/notifications": <PathIcon d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 21h4" />,
  "/delegations": <PathIcon d="M8 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 21v-2a5 5 0 0 1 5-5h2M16 11l3 3-3 3M12 14h7" />,
  "/profile": <PathIcon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />,
  "/admin": <PathIcon d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  "/admin/users": <PathIcon d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M17 4a4 4 0 0 1 0 7M19 21v-1a6 6 0 0 0-2-4.5" />,
  "/admin/departments": <PathIcon d="M3 21h18M5 21V7l7-4 7 4v14M10 21v-5h4v5" />,
  "/admin/categories": <PathIcon d="M3 7h18M3 12h18M3 17h10" />,
  "/admin/templates": <PathIcon d="M4 5h16M4 12h16M4 19h9" />,
  "/admin/reports": <PathIcon d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  "/admin/audit": <PathIcon d="M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
};

function PathIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px] shrink-0"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

export function AppShell({
  user,
  inboxCount,
  unreadCount,
  children,
}: {
  user: SessionUser;
  inboxCount: number;
  unreadCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Navigating on a phone should dismiss the drawer.
  useEffect(() => setOpen(false), [pathname]);

  const main: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/inbox", label: "Inbox", badge: inboxCount },
    { href: "/memos", label: "My memos" },
    { href: "/completed", label: "Completed" },
    { href: "/search", label: "Search" },
    { href: "/notifications", label: "Notifications", badge: unreadCount },
    { href: "/delegations", label: "Delegation" },
    { href: "/profile", label: "Profile" },
  ];

  const admin: NavItem[] = [
    { href: "/admin", label: "Organization" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/departments", label: "Departments" },
    { href: "/admin/categories", label: "Categories" },
    { href: "/admin/templates", label: "Workflow templates" },
    { href: "/admin/reports", label: "Reports" },
    { href: "/admin/audit", label: "Audit log" },
  ];

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  const navLink = (item: NavItem) => (
    <Link
      key={item.href}
      href={item.href}
      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
        isActive(item.href)
          ? "bg-brand-50 text-brand-700"
          : "text-ink-600 hover:bg-ink-50 hover:text-ink-900"
      }`}
    >
      <span className={isActive(item.href) ? "text-brand-600" : "text-ink-400"}>
        {ICONS[item.href]}
      </span>
      <span className="flex-1">{item.label}</span>
      {item.badge ? (
        <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      ) : null}
    </Link>
  );

  return (
    <div className="flex min-h-screen bg-ink-50">
      {/* backdrop for the mobile drawer */}
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-ink-900/40 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-ink-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center gap-2.5 border-b border-ink-100 px-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
            MF
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-ink-900">MemoFlow</p>
            <p className="truncate text-[11px] text-ink-500">{user.organizationName}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {main.map(navLink)}

          {user.role === "ORG_ADMIN" && (
            <>
              <p className="px-3 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                Administration
              </p>
              {admin.map(navLink)}
            </>
          )}
        </nav>

        <div className="border-t border-ink-100 p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-bold text-ink-600">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
              <p className="truncate text-[11px] text-ink-500">
                {user.role === "ORG_ADMIN" ? "Administrator" : user.designation || "Member"}
              </p>
            </div>
          </div>
          <form action="/api/logout" method="post" className="mt-1">
            <button
              type="submit"
              className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-600 transition hover:bg-ink-50 hover:text-ink-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-ink-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg p-2 text-ink-600 hover:bg-ink-50"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
          </button>
          <span className="text-sm font-bold text-ink-900">MemoFlow</span>
          {inboxCount > 0 && (
            <Link
              href="/inbox"
              className="ml-auto rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white"
            >
              {inboxCount} to action
            </Link>
          )}
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
