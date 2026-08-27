import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-ink-50">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              MF
            </span>
            <span className="text-lg font-bold tracking-tight text-ink-900">MemoFlow</span>
          </Link>
          {children}
        </div>
      </div>
      <footer className="pb-8 text-center text-xs text-ink-400">
        Inter-Office Memo Management System · CSE226
      </footer>
    </div>
  );
}
