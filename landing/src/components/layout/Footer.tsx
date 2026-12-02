import { ArrowUpRight, Heart } from "lucide-react";
import { MussyLogo } from "@/components/ui/MussyLogo";
import { GitHubIcon } from "@/components/ui/PlatformIcons";
import { GITHUB_RELEASES_URL, GITHUB_REPO_URL } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";

interface FooterProps {
  latestTag: string;
  onOpenSupport: () => void;
}

export function Footer({ latestTag, onOpenSupport }: FooterProps) {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-void)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-md space-y-3">
          <div className="flex items-center gap-2.5">
            <MussyLogo size={28} />
            <span className="text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Mussy
            </span>
            <span className="font-mono-code text-xs text-[var(--text-muted)]">
              {latestTag}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.footer.tagline}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            © {new Date().getFullYear()} Nguyễn Tài Phát · {t.footer.rights}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] no-underline transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)]"
          >
            <GitHubIcon size={14} />
            <span>{t.footer.links.github}</span>
          </a>

          <a
            href={GITHUB_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span>{t.footer.links.releases}</span>
            <ArrowUpRight size={13} />
          </a>

          <a
            href={`${GITHUB_REPO_URL}/issues`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span>{t.footer.links.issues}</span>
            <ArrowUpRight size={13} />
          </a>

          <button
            type="button"
            onClick={onOpenSupport}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
          >
            <Heart size={13} strokeWidth={2} />
            <span>{t.footer.links.support}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
