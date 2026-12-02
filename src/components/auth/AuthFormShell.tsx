import { Link } from "@/lib/router";
import type { ReactNode } from "react";
import { MussyLogo } from "@/components/brand/MussyLogo";

interface AuthFormShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthFormShell({ title, subtitle, children }: AuthFormShellProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
      <div className="flex items-center justify-between">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
        <Link
          href="/"
          className="mussy-focus-ring rounded-[8px] px-3 py-2 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          Back to app
        </Link>
      </div>

      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">{subtitle}</p>
      </div>

      <div className="animate-modal-surface rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        {children}
      </div>
    </main>
  );
}
