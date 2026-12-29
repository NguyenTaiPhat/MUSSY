"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Moon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";

export interface SleepTimerControlProps {
  className?: string;
  tone?: "theme" | "dark" | "dock";
}

export function SleepTimerControl({
  className,
  tone = "theme",
}: SleepTimerControlProps) {
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);
  const sleepAfterTrack = usePlayerStore((s) => s.sleepAfterTrack);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const { t } = useTranslation();

  const sleepOptions: Array<{
    label: string;
    mode: number | "end-of-track" | null;
  }> = [
    { label: t.sleepOff, mode: null },
    { label: `15 ${t.sleepMinUnit}`, mode: 15 },
    { label: `30 ${t.sleepMinUnit}`, mode: 30 },
    { label: `45 ${t.sleepMinUnit}`, mode: 45 },
    { label: `60 ${t.sleepMinUnit}`, mode: 60 },
    { label: t.sleepEndOfTrack, mode: "end-of-track" },
  ];

  const [open, setOpen] = useState(false);
  const [selectedMinutes, setSelectedMinutes] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top: number;
    transformOrigin: string;
  } | null>(null);

  const isActive = sleepAfterTrack || sleepTimerEndsAt !== null;

  const updateMenuPosition = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setMenuPos(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;
    const menuWidth = 164;
    const estHeight = 236;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceAbove >= estHeight || spaceAbove >= vh - rect.bottom - margin - gap;
    const left = Math.max(
      margin,
      Math.min(vw - menuWidth - margin, rect.right - menuWidth),
    );
    const top = openUpward
      ? Math.max(margin, rect.top - gap - estHeight)
      : Math.min(vh - estHeight - margin, rect.bottom + gap);
    setMenuPos({
      left,
      top,
      transformOrigin: openUpward ? "bottom right" : "top right",
    });
  }, []);

  useEffect(() => {
    if (sleepTimerEndsAt === null) {
      setSelectedMinutes(null);
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => {
      clearInterval(timer);
    };
  }, [sleepTimerEndsAt]);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    const onViewportChange = (event?: Event) => {
      if (
        event?.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      updateMenuPosition();
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        (containerRef.current && target && containerRef.current.contains(target)) ||
        (menuRef.current && target && menuRef.current.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };

    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, {
      capture: true,
      passive: true,
    });
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, updateMenuPosition]);

  const remainingMin =
    sleepTimerEndsAt !== null
      ? Math.max(1, Math.ceil((sleepTimerEndsAt - nowMs) / 60_000))
      : null;

  const menuNode = open ? (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Sleep timer options"
      style={
        menuPos
          ? {
              left: `${menuPos.left}px`,
              top: `${menuPos.top}px`,
              transformOrigin: menuPos.transformOrigin,
            }
          : undefined
      }
      className={cn(
        "animate-popover-enter fixed z-[80] w-[164px] rounded-[12px] border p-1 shadow-xl",
        !menuPos && "right-3 bottom-20 origin-bottom-right",
        tone === "dark"
          ? "border-white/15 bg-[#16161a]/95 text-white backdrop-blur-xl"
          : tone === "dock"
            ? "border-[var(--dock-border)] bg-[var(--bg-card)]/95 text-[var(--text-primary)] backdrop-blur-xl"
            : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]",
      )}
    >
      <p
        className={cn(
          "px-2.5 py-1.5 text-[11px] font-medium",
          tone === "dark" ? "text-white/55" : "text-[var(--text-muted)]",
        )}
      >
        {t.sleepTimer}
      </p>
      {sleepOptions.map((option) => {
        const selected =
          (option.mode === null && !isActive) ||
          (option.mode === "end-of-track" && sleepAfterTrack) ||
          (typeof option.mode === "number" &&
            sleepTimerEndsAt !== null &&
            selectedMinutes === option.mode);

        return (
          <button
            key={option.label}
            type="button"
            role="menuitem"
            aria-checked={selected}
            onClick={() => {
              setSelectedMinutes(typeof option.mode === "number" ? option.mode : null);
              setSleepTimer(option.mode);
              setNowMs(Date.now());
              setOpen(false);
            }}
            className={cn(
              "mussy-focus-ring flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 ease-[var(--ease-mussy)]",
              tone === "dark"
                ? "hover:bg-white/10"
                : "hover:bg-[var(--bg-raised)]",
              selected
                ? "font-medium text-[var(--accent)]"
                : tone === "dark"
                  ? "text-white/90"
                  : "text-[var(--text-primary)]",
            )}
          >
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Sleep timer"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "mussy-focus-ring flex h-8 items-center justify-center gap-1 px-2 transition-colors duration-[var(--duration-quick)] active:scale-90",
          tone === "theme" ? "rounded-[8px]" : "rounded-full",
          isActive
            ? tone === "dark"
              ? "bg-white/15 text-[var(--accent)]"
              : tone === "dock"
                ? "bg-[var(--dock-surface-active)] text-[var(--accent)]"
                : "bg-[var(--bg-raised)] text-[var(--accent)]"
            : tone === "dark"
              ? "text-white/75 hover:bg-white/15 hover:text-white"
              : tone === "dock"
                ? "text-[var(--dock-text-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
        )}
      >
        <Moon size={16} strokeWidth={1.5} />
        {sleepAfterTrack ? (
          <span className="font-mono-time text-[11px]">EOT</span>
        ) : remainingMin !== null ? (
          <span className="font-mono-time text-[11px]">{remainingMin}m</span>
        ) : null}
      </button>

      {menuNode
        ? typeof document !== "undefined"
          ? createPortal(menuNode, document.body)
          : menuNode
        : null}
    </div>
  );
}
