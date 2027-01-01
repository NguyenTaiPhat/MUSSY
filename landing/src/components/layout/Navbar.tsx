import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Menu, Moon, Sun, X } from "lucide-react";
import { MussyLogo } from "@/components/ui/MussyLogo";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";

interface NavbarProps {
  latestTag: string;
  onQuickDownload: () => void;
}

export function Navbar({ latestTag, onQuickDownload }: NavbarProps) {
  const { lang, setLang, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "#overview", label: t.nav.overview },
    { href: "#experience", label: t.nav.experience },
    { href: "#download", label: t.nav.download },
    { href: "#install-guide", label: t.nav.installGuide },
    { href: "#updates", label: t.nav.updates },
    { href: "#changelog", label: t.nav.changelog },
  ];

  return (
    <header
      className={cn(
        "fixed top-0 right-0 left-0 z-40 transition-all duration-300",
        scrolled
          ? "border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-2xl"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-6">
        <a
          href="#overview"
          className="group flex items-center gap-2.5 text-[var(--text-primary)] no-underline"
        >
          <MussyLogo
            size={28}
            className="transition-transform duration-300 group-hover:scale-105"
          />
          <span className="text-[15px] font-bold tracking-[-0.025em]">Mussy</span>
          <span className="font-mono-code hidden text-[11px] font-medium text-[var(--text-muted)] sm:inline-block">
            {latestTag}
          </span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex">
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[13.5px] font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {/* Minimal typographic VI / EN language toggle */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold tracking-wider uppercase"
          >
            <button
              type="button"
              onClick={() => setLang("vi")}
              aria-pressed={lang === "vi"}
              className={cn(
                "cursor-pointer px-1 py-0.5 transition-colors",
                lang === "vi"
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
              )}
            >
              vi
            </button>
            <span aria-hidden="true" className="text-[var(--border-strong)]">
              /
            </span>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={cn(
                "cursor-pointer px-1 py-0.5 transition-colors",
                lang === "en"
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
              )}
            >
              en
            </button>
          </div>

          <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-hairline)]" />

          {/* Minimal Dark / Light icon button */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t.nav.switchTheme}
            title={t.nav.switchTheme}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ rotate: -35, opacity: 0, scale: 0.75 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 35, opacity: 0, scale: 0.75 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                {theme === "dark" ? (
                  <Sun size={15} strokeWidth={1.75} />
                ) : (
                  <Moon size={15} strokeWidth={1.75} />
                )}
              </motion.span>
            </AnimatePresence>
          </button>

          {/* Refined solid monochrome Download CTA */}
          <button
            type="button"
            onClick={onQuickDownload}
            className="hidden cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-4 py-1.5 text-[13px] font-semibold text-[var(--cta-ink)] transition-opacity duration-150 hover:opacity-88 active:scale-[0.98] sm:inline-flex"
          >
            <Download size={13} strokeWidth={2.1} />
            <span>{t.nav.downloadNow}</span>
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileOpen}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-raised)] lg:hidden"
          >
            {mobileOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 lg:hidden"
          >
            <div className="mx-auto flex max-w-6xl flex-col gap-1">
              {links.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-2 py-2.5 text-sm font-medium text-[var(--text-primary)] no-underline hover:bg-[var(--bg-raised)]"
                >
                  {item.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onQuickDownload();
                }}
                className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--cta-ink)]"
              >
                <Download size={14} />
                <span>
                  {t.nav.downloadNow} ({latestTag})
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
