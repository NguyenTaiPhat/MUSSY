"use client";

import { Link } from "@/lib/router";
import { usePathname } from "@/lib/router";
import { Home, Library, Search, Settings } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const mobileTabs = [
    { href: "/", label: t.home, icon: Home },
    { href: "/search", label: t.search, icon: Search },
    { href: "/library", label: t.libraryShort, icon: Library },
    { href: "/settings/account", label: t.settings, icon: Settings },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-40 flex h-14 items-center justify-around border-t border-[var(--border-hairline)] bg-[var(--bg-rail)] px-2 md:hidden"
    >
      {mobileTabs.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "mussy-focus-ring flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] transition-[color,transform] duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] active:scale-90",
              active
                ? "text-[var(--text-primary)] font-medium"
                : "text-[var(--text-muted)]",
            )}
          >
            <Icon
              size={18}
              strokeWidth={1.5}
              className={cn(
                "transition-transform duration-[var(--duration-quick)] ease-[var(--ease-bounce)]",
                active ? "scale-110 text-[var(--accent)]" : undefined,
              )}
            />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
