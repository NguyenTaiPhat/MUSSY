import { useState } from "react";
import { motion } from "framer-motion";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useDemoPlayer } from "@/hooks/useDemoPlayer";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";

export function HotkeysLab() {
  const { togglePlay, nextTrack, prevTrack, cycleWidgetStyle, toggleMiniLyrics } =
    useDemoPlayer();
  const { t } = useLanguage();
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const shortcuts = [
    {
      id: "space",
      keys: ["Ctrl", "Alt", "Space"],
      label: t.playground.hotkeys.actions.playPause,
      run: togglePlay,
    },
    {
      id: "right",
      keys: ["Ctrl", "Alt", "→"],
      label: t.playground.hotkeys.actions.next,
      run: nextTrack,
    },
    {
      id: "left",
      keys: ["Ctrl", "Alt", "←"],
      label: t.playground.hotkeys.actions.prev,
      run: prevTrack,
    },
    {
      id: "widget",
      keys: ["Ctrl", "Alt", "W"],
      label: t.playground.hotkeys.actions.widget,
      run: cycleWidgetStyle,
    },
    {
      id: "lyrics",
      keys: ["Ctrl", "Alt", "L"],
      label: t.playground.hotkeys.actions.lyrics,
      run: toggleMiniLyrics,
    },
  ];

  const trigger = (id: string, label: string, fn: () => void) => {
    fn();
    setActiveKey(id);
    setLastAction(label);
    window.setTimeout(() => {
      setActiveKey((prev) => (prev === id ? null : prev));
    }, 320);
  };

  return (
    <SpotlightCard className="p-6 sm:p-7">
      <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
        {t.playground.hotkeys.title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
        {t.playground.hotkeys.description}
      </p>

      <div className="mt-5 space-y-2">
        {shortcuts.map((item) => {
          const isPressed = activeKey === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.985, y: 1 }}
              onClick={() => trigger(item.id, item.label, item.run)}
              className={cn(
                "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                isPressed
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)]",
              )}
            >
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {item.label}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className={cn(
                      "font-mono-code inline-flex min-w-[26px] items-center justify-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium shadow-[0_2px_0_0_var(--border-hairline)]",
                      isPressed
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
                    )}
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </motion.button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-void)] px-3 py-2 text-[11.5px]">
        <span className="text-[var(--text-muted)]">
          {lastAction ? t.playground.hotkeys.lastTriggered : t.playground.hotkeys.readyPrompt}
        </span>
        {lastAction && (
          <span className="font-mono-code font-semibold text-[var(--accent)]">
            {lastAction}
          </span>
        )}
      </div>
    </SpotlightCard>
  );
}
