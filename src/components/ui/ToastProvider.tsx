"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, Check, Info, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type ToastTone = "neutral" | "positive" | "negative";

interface ToastItem {
  id: string;
  title: string;
  tone: ToastTone;
  closing?: boolean;
}

interface ToastContextValue {
  toast: (input: { title: string; tone?: ToastTone }) => void;
}

const TOAST_TONE_STYLES: Record<
  ToastTone,
  {
    icon: typeof Check;
    iconClass: string;
    ring: string;
  }
> = {
  positive: {
    icon: Check,
    iconClass: "text-[var(--status-positive)]",
    ring: "border-[var(--border-hairline)]",
  },
  negative: {
    icon: AlertCircle,
    iconClass: "text-[var(--status-negative)]",
    ring: "border-[var(--status-negative)]/35",
  },
  neutral: {
    icon: Info,
    iconClass: "text-[var(--accent)]",
    ring: "border-[var(--border-hairline)]",
  },
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const toastSeqRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, closing: true } : item)),
    );
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 175);
  }, []);

  const toast = useCallback(
    ({ title, tone = "neutral" }: { title: string; tone?: ToastTone }) => {
      const id = `${Date.now()}-${++toastSeqRef.current}`;
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, 3600);
      timersRef.current.set(id, timer);
      setItems((prev) => {
        // Deduplicate identical active message so rapid setting changes don't stack duplicates
        const duplicate = prev.find(
          (item) => item.title === title && item.tone === tone,
        );
        if (duplicate) {
          const dupTimer = timersRef.current.get(duplicate.id);
          if (dupTimer !== undefined) {
            window.clearTimeout(dupTimer);
            timersRef.current.delete(duplicate.id);
          }
        }
        const filtered = duplicate
          ? prev.filter((item) => item.id !== duplicate.id)
          : prev;
        const kept = filtered.slice(-3);
        const evicted = filtered.slice(0, filtered.length - kept.length);
        for (const item of evicted) {
          const evictedTimer = timersRef.current.get(item.id);
          if (evictedTimer !== undefined) {
            window.clearTimeout(evictedTimer);
            timersRef.current.delete(item.id);
          }
        }
        return [...kept, { id, title, tone }];
      });
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4 md:top-5"
      >
        {items.map((item) => {
          const style = TOAST_TONE_STYLES[item.tone];
          const Icon = style.icon;

          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "mussy-dock-glass pointer-events-auto inline-flex max-w-[min(92vw,420px)] items-center gap-2 rounded-full border bg-[var(--bg-card)]/92 py-1.5 pr-2 pl-3.5 text-[13px] font-medium text-[var(--text-primary)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.34)]",
                item.closing
                  ? "animate-toast-exit pointer-events-none"
                  : "animate-toast-enter",
                style.ring,
              )}
            >
              <Icon
                size={15}
                strokeWidth={2.25}
                aria-hidden="true"
                className={cn("shrink-0", style.iconClass)}
              />
              <span className="truncate leading-snug">{item.title}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="mussy-focus-ring ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}
