import type { SponsorBlockSegment } from "@/lib/desktop/audio-stream-bridge";

export interface SponsorSkipMatch {
  segment: SponsorBlockSegment;
  seekTargetSec: number;
  category: string;
}

export const SPONSORBLOCK_CATEGORY_LABELS: Record<
  string,
  { vi: string; en: string }
> = {
  sponsor: { vi: "Được tài trợ", en: "Sponsor" },
  selfpromo: { vi: "Tự quảng cáo", en: "Self-Promotion" },
  interaction: { vi: "Nhắc tương tác", en: "Interaction Reminder" },
  intro: { vi: "Mở đầu", en: "Intro / Intermission" },
  outro: { vi: "Kết thúc / Credit", en: "Outro / Endcards" },
  preview: { vi: "Xem trước / Tóm tắt", en: "Preview / Recap" },
  music_offtopic: { vi: "Ngoài âm nhạc", en: "Non-Music Section" },
  filler: { vi: "Lấp khoảng trống", en: "Filler / Tangent" },
};

export function findSponsorBlockSkipTarget(
  currentTimeSec: number,
  segments: readonly SponsorBlockSegment[],
  skippedUuids: ReadonlySet<string>,
  durationSec?: number,
): SponsorSkipMatch | null {
  if (!Number.isFinite(currentTimeSec) || segments.length === 0) {
    return null;
  }

  for (const seg of segments) {
    if (skippedUuids.has(seg.uuid)) continue;
    if (!Number.isFinite(seg.startSec) || !Number.isFinite(seg.endSec)) continue;
    if (seg.endSec - seg.startSec < 0.5) continue;

    if (currentTimeSec >= seg.startSec - 0.15 && currentTimeSec < seg.endSec - 0.35) {
      let target = seg.endSec;
      if (
        typeof durationSec === "number" &&
        Number.isFinite(durationSec) &&
        durationSec > 1 &&
        target >= durationSec - 0.3
      ) {
        target = Math.max(seg.startSec, durationSec - 0.2);
      }
      return {
        segment: seg,
        seekTargetSec: target,
        category: seg.category,
      };
    }
  }

  return null;
}
