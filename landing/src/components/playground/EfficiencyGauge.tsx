import { motion } from "framer-motion";
import { Cpu, Layers, RefreshCw } from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useLanguage } from "@/hooks/useLanguage";

export function EfficiencyGauge() {
  const { t } = useLanguage();

  const metrics = [
    {
      label: t.playground.efficiency.installerLabel,
      mussyVal: "~10 MB",
      electronVal: "~160 MB",
      mussyPct: 9,
      electronPct: 100,
    },
    {
      label: t.playground.efficiency.ramActiveLabel,
      mussyVal: "~45 MB",
      electronVal: "~350 MB",
      mussyPct: 14,
      electronPct: 100,
    },
    {
      label: t.playground.efficiency.ramTrayLabel,
      mussyVal: "~18 MB",
      electronVal: "~210 MB",
      mussyPct: 10,
      electronPct: 78,
    },
  ];

  const capabilities = [
    { icon: Layers, label: t.playground.efficiency.pillSync },
    { icon: Cpu, label: t.playground.efficiency.pillTray },
    { icon: RefreshCw, label: t.playground.efficiency.pillUpdater },
  ];

  return (
    <SpotlightCard className="p-6 sm:p-7">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-lg">
          <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            {t.playground.efficiency.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.playground.efficiency.description}
          </p>
        </div>
        <span className="font-mono-code shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] text-[var(--text-muted)]">
          Rust · LTO · WebView2
        </span>
      </div>

      {/* Comparison Bars */}
      <div className="mt-6 space-y-5">
        {metrics.map((metric, idx) => (
          <div key={metric.label} className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">{metric.label}</span>
              <div className="font-mono-code flex items-center gap-3 text-[11px]">
                <span className="font-semibold text-[var(--accent)]">{metric.mussyVal}</span>
                <span className="text-[var(--text-muted)]">vs {metric.electronVal}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              {/* Mussy bar */}
              <div className="flex items-center gap-3">
                <span className="w-36 shrink-0 text-[11px] font-medium text-[var(--text-secondary)] sm:w-40">
                  {t.playground.efficiency.mussyLabel}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{
                      duration: 0.75,
                      delay: idx * 0.08,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      width: `${metric.mussyPct}%`,
                      transformOrigin: "0% 50%",
                    }}
                    className="h-full rounded-full bg-[var(--accent)]"
                  />
                </div>
              </div>

              {/* Typical Electron bar */}
              <div className="flex items-center gap-3">
                <span className="w-36 shrink-0 text-[11px] text-[var(--text-muted)] sm:w-40">
                  {t.playground.efficiency.electronLabel}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{
                      duration: 0.85,
                      delay: idx * 0.08 + 0.08,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{
                      width: `${metric.electronPct}%`,
                      transformOrigin: "0% 50%",
                    }}
                    className="h-full rounded-full bg-[var(--border-strong)]"
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-5 text-[11px] text-[var(--text-muted)]">
        * {t.playground.efficiency.benchmarkNote}
      </p>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-5">
        {capabilities.map((cap) => {
          const Icon = cap.icon;
          return (
            <span
              key={cap.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
            >
              <Icon size={13} className="text-[var(--accent)]" />
              <span>{cap.label}</span>
            </span>
          );
        })}
      </div>
    </SpotlightCard>
  );
}
