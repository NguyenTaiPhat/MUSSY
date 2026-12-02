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
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "#overview", label: t.nav.overview },
    { href: "#experience", label: t.nav.experience },
    { href: "#download", label: t.nav.download },
    { href: "#updates", label: t.nav.updates },
    { href: "#changelog", label: t.nav.changelog },
  ];

  return (
    <header className="fixed top-0 right-0 left-0 z-40 px-4 pt-3.5 sm:px-6">
      <div
        className={cn(
          "mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-2.5 transition-all duration-300",
          scrolled
            ? "border border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-xl shadow-[0_12px_36px_-18px_rgba(0,0,0,0.45)]"
            : "border border-transparent bg-transparent",
        )}
      >
        <a
          href="#overview"
          className="group flex items-center gap-2.5 text-[var(--text-primary)] no-underline"
        >
          <MussyLogo
            size={30}
            className="transition-transform duration-300 group-hover:scale-105"
          />
          <span className="text-[15px] font-bold tracking-[-0.02em]">Mussy</span>
          <span className="font-mono-code hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-block">
            {latestTag}
          </span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-[var(--text-secondary)] no-underline transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {/* Animated VI / EN pill toggle */}
          <div
            role="group"
            aria-label="Language"
            className="relative flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
          >
            {(["vi", "en"] as const).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  aria-pressed={active}
                  className={cn(
                    "relative z-10 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide transition-colors",
                    active ? "text-[var(--cta-ink)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-lang-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--cta-bg)]"
                    />
                  )}
                  {code}
                </button>
              );
            })}
          </div>

          {/* Animated Dark / Light switch */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t.nav.switchTheme}
            title={t.nav.switchTheme}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ rotate: -40, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 40, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                {theme === "dark" ? <Sun size={14} strokeWidth={1.75} /> : <Moon size={14} strokeWidth={1.75} />}
              </motion.span>
            </AnimatePresence>
          </button>

          {/* Direct Download CTA */}
          <button
            type="button"
            onClick={onQuickDownload}
            className="hidden cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--accent-ink)] transition-transform duration-150 hover:brightness-110 active:scale-[0.97] sm:inline-flex"
          >
            <Download size={14} strokeWidth={2} />
            <span>{t.nav.downloadNow}</span>
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileOpen}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] lg:hidden"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-2 max-w-6xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-2xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {links.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] no-underline hover:bg-[var(--bg-raised)]"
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
                className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-ink)]"
              >
                <Download size={15} />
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
