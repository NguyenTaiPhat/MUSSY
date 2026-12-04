"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowUp } from "lucide-react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { PageTransition } from "@/components/layout/PageTransition";
import { RightPanel } from "@/components/layout/RightPanel";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { useUIStore } from "@/stores/ui-store";

export function AppShell({ children }: { children: ReactNode }) {
  const { language } = useTranslation();
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 360);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="relative flex min-h-dvh w-full bg-transparent text-[var(--text-primary)]">
      <div className="relative z-10 flex min-h-dvh w-full max-w-full min-w-0 overflow-x-clip">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-x-clip pb-36 md:pb-[96px]">
          <TopBar />
          <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-6 md:px-6 lg:px-8">
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
        <RightPanel />
      </div>
      <MobileBottomNav />
      <CommandPalette />

      {/* Floating Back-to-Top button */}
      <button
        type="button"
        aria-label={language === "vi" ? "Quay lên đầu trang" : "Back to top"}
        title={language === "vi" ? "Quay lên đầu trang" : "Back to top"}
        onClick={scrollToTop}
        className={cn(
          "mussy-focus-ring fixed right-4 bottom-[134px] z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-primary)] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.4)] backdrop-blur-xl transition-[opacity,transform,color,border-color,right] duration-200 ease-[var(--ease-spring-snap)] hover:-translate-y-0.5 hover:border-[var(--accent)]/60 hover:text-[var(--accent)] active:scale-90 md:bottom-24",
          rightPanelOpen ? "md:right-6 xl:right-[356px]" : "md:right-6",
          showBackToTop
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-3 scale-90 opacity-0",
        )}
      >
        <ArrowUp size={18} strokeWidth={2.1} />
      </button>
    </div>
  );
}
