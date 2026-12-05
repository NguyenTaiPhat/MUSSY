"use client";

import { useState, type CSSProperties } from "react";
import { formatDurationCompact, formatEqPresetName } from "@/lib/recap/stats-export";
import { cn } from "@/lib/utils/cn";
import type { RecapSummary } from "@/stores/listening-stats-store";

type ChartMode = "hourly" | "weekday";

const WEEKDAY_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface ListeningStatsChartsProps {
  summary: RecapSummary;
  isVi: boolean;
}

export function ListeningStatsCharts({
  summary,
  isVi,
}: ListeningStatsChartsProps) {
  const [chartMode, setChartMode] = useState<ChartMode>("hourly");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxHour = Math.max(1, ...summary.hourlyDistribution);
  const maxWeekday = Math.max(1, ...summary.weekdayDistribution);
  const peakWeekdayIdx = summary.weekdayDistribution.reduce(
    (best, val, i, arr) => (val > (arr[best] ?? -1) ? i : best),
    0,
  );

  const eqLabel = formatEqPresetName(summary.soundDna.topEqPreset, isVi);
  const eqSummary = summary.soundDna.topAutoEqHeadphone
    ? `${eqLabel} (${summary.soundDna.topAutoEqHeadphone})`
    : eqLabel;

  const activeSelectionText = (() => {
    if (chartMode === "hourly") {
      const hr = hoveredIdx ?? summary.peakHour;
      const secs = summary.hourlyDistribution[hr] ?? 0;
      const label = hoveredIdx !== null ? `${hr}:00` : isVi ? `Cao điểm ${hr}:00` : `Peak ${hr}:00`;
      const mins = secs > 0 ? Math.max(1, Math.round(secs / 60)) : 0;
      return `${label} · ${mins} ${isVi ? "phút" : "mins"}`;
    }
    const dayIdx = hoveredIdx ?? peakWeekdayIdx;
    const dayName = (isVi ? WEEKDAY_VI : WEEKDAY_EN)[dayIdx] ?? "";
    const secs = summary.weekdayDistribution[dayIdx] ?? 0;
    const mins = secs > 0 ? Math.max(1, Math.round(secs / 60)) : 0;
    return `${dayName} · ${mins} ${isVi ? "phút" : "mins"}`;
  })();

  return (
    <section className="grid grid-cols-1 gap-4 @[820px]:grid-cols-12">
      {/* Left: Time Distribution Bar Chart */}
      <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 @[820px]:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isVi ? "Thời điểm nghe nhạc" : "Listening Activity"}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)] tabular-nums">
              {activeSelectionText}
            </p>
          </div>

          <div className="inline-flex rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setChartMode("hourly");
                setHoveredIdx(null);
              }}
              className={cn(
                "cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                chartMode === "hourly"
                  ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {isVi ? "Theo giờ (24h)" : "Hourly"}
            </button>
            <button
              type="button"
              onClick={() => {
                setChartMode("weekday");
                setHoveredIdx(null);
              }}
              className={cn(
                "cursor-pointer rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                chartMode === "weekday"
                  ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {isVi ? "Trong tuần" : "By day"}
            </button>
          </div>
        </div>

        {chartMode === "hourly" ? (
          <div className="mt-5">
            <div className="flex h-36 items-end gap-1 border-b border-[var(--border-hairline)] pb-1.5 sm:gap-1.5">
              {summary.hourlyDistribution.map((secs, hr) => {
                const isPeak = hr === summary.peakHour && secs > 0;
                const heightPct =
                  secs > 0 ? Math.max(8, Math.round((secs / maxHour) * 100)) : 4;
                return (
                  <button
                    key={hr}
                    type="button"
                    aria-label={`${hr}:00`}
                    onMouseEnter={() => setHoveredIdx(hr)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(hr)}
                    onBlur={() => setHoveredIdx(null)}
                    className="group flex h-full min-w-0 flex-1 cursor-pointer items-end"
                  >
                    <span
                      className={cn(
                        "animate-recap-bar-rise w-full rounded-t-[3px] transition-colors duration-150",
                        isPeak
                          ? "bg-[var(--accent)]"
                          : secs > 0
                            ? "bg-[var(--text-primary)]/28 group-hover:bg-[var(--accent)]/80"
                            : "bg-[var(--text-primary)]/8 group-hover:bg-[var(--text-primary)]/20",
                      )}
                      style={
                        {
                          height: `${heightPct}%`,
                          "--recap-bar-i": hr,
                        } as CSSProperties
                      }
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
              <span>0h</span>
              <span>6h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <div className="grid h-36 grid-cols-7 items-end gap-2.5 border-b border-[var(--border-hairline)] pb-1.5">
              {summary.weekdayDistribution.map((secs, idx) => {
                const isPeak = idx === peakWeekdayIdx && secs > 0;
                const heightPct =
                  secs > 0
                    ? Math.max(8, Math.round((secs / maxWeekday) * 100))
                    : 5;
                const dayLabel = (isVi ? WEEKDAY_VI : WEEKDAY_EN)[idx] ?? "";
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={dayLabel}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    className="group flex h-full cursor-pointer items-end"
                  >
                    <span
                      className={cn(
                        "animate-recap-bar-rise w-full rounded-t-[4px] transition-colors duration-150",
                        isPeak
                          ? "bg-[var(--accent)]"
                          : secs > 0
                            ? "bg-[var(--text-primary)]/28 group-hover:bg-[var(--accent)]/80"
                            : "bg-[var(--text-primary)]/8 group-hover:bg-[var(--text-primary)]/20",
                      )}
                      style={
                        {
                          height: `${heightPct}%`,
                          "--recap-bar-i": idx,
                        } as CSSProperties
                      }
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-7 text-center font-mono text-[11px] text-[var(--text-muted)]">
              {(isVi ? WEEKDAY_VI : WEEKDAY_EN).map((lbl, idx) => (
                <span
                  key={lbl}
                  className={cn(
                    idx === peakWeekdayIdx &&
                      summary.weekdayDistribution[idx]! > 0
                      ? "font-semibold text-[var(--accent)]"
                      : undefined,
                  )}
                >
                  {lbl}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: Factual Listening & Audio Breakdown Table */}
      <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 @[820px]:col-span-5">
        <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
          {isVi ? "Số liệu chi tiết & Âm thanh" : "Details & Audio Profile"}
        </h2>

        <dl className="mt-3 divide-y divide-[var(--border-hairline)] text-[13px]">
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">
              {isVi ? "Nghe lặp nhiều nhất" : "Peak single-day repeat"}
            </dt>
            <dd className="min-w-0 truncate text-right font-medium text-[var(--text-primary)] tabular-nums">
              {summary.obsession
                ? `${summary.obsession.title} (${summary.obsession.dayPlays} ${isVi ? "lượt" : "plays"})`
                : summary.topTracks[0]
                  ? `${summary.topTracks[0].title} (${formatDurationCompact(summary.topTracks[0].seconds, isVi)})`
                  : "—"}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">
              {isVi ? "Khám phá / Nghe lại" : "Discovery vs Repeats"}
            </dt>
            <dd className="font-medium text-[var(--text-primary)] tabular-nums">
              {summary.discoveryRatioPct}% / {100 - summary.discoveryRatioPct}%
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">
              {isVi ? "Chuỗi nghe liên tiếp" : "Listening streak"}
            </dt>
            <dd className="font-medium text-[var(--text-primary)] tabular-nums">
              {isVi
                ? `${summary.streakDays} ngày (kỷ lục ${summary.longestStreakDays} ngày)`
                : `${summary.streakDays}d (best ${summary.longestStreakDays}d)`}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">
              {isVi ? "Luồng & Codec chính" : "Primary Stream"}
            </dt>
            <dd className="font-medium text-[var(--text-primary)] tabular-nums">
              {summary.soundDna.topCodec}
              {summary.soundDna.eightDPct > 0
                ? ` · 8D ${summary.soundDna.eightDPct}%`
                : ""}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">10-Band EQ</dt>
            <dd className="min-w-0 truncate text-right font-medium text-[var(--text-primary)]">
              {eqSummary}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-[var(--text-muted)]">SponsorBlock</dt>
            <dd className="font-medium text-[var(--text-primary)] tabular-nums">
              {isVi
                ? `Đã bỏ qua ${summary.soundDna.sponsorSavedSec} giây`
                : `${summary.soundDna.sponsorSavedSec}s skipped`}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
