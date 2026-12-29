"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Headphones,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves,
} from "lucide-react";
import { CircleCheck } from "@/components/ui/CircleCheck";
import { cn } from "@/lib/utils/cn";
import {
  fetchAutoEqProfile,
  searchAutoEqProfiles,
  type AutoEqSearchResult,
  type StreamAudioQuality,
} from "@/lib/desktop/audio-stream-bridge";
import { SPONSORBLOCK_CATEGORY_LABELS } from "@/lib/audio/sponsorblock";
import {
  ALL_SPONSORBLOCK_CATEGORIES,
  EQ_BAND_LABELS,
  type EqPresetId,
  type ReverbPresetId,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";

type StudioTab = "fx" | "eq" | "stream";

const STATIC_PRESET_OPTIONS: Array<{
  id: Exclude<EqPresetId, "custom" | "autoeq">;
  vi: string;
  en: string;
}> = [
  { id: "flat", vi: "Phẳng", en: "Flat" },
  { id: "bass_boost", vi: "Tăng Bass", en: "Bass Boost" },
  { id: "vocal", vi: "Giọng hát", en: "Vocal" },
  { id: "acoustic", vi: "Acoustic", en: "Acoustic" },
  { id: "electronic", vi: "Electronic", en: "Electronic" },
  { id: "rock", vi: "Rock", en: "Rock" },
  { id: "late_night", vi: "Đêm muộn", en: "Late Night" },
];

const REVERB_PRESET_OPTIONS: Array<{
  id: ReverbPresetId;
  vi: string;
  en: string;
}> = [
  { id: "room", vi: "Phòng", en: "Room" },
  { id: "hall", vi: "Hội trường", en: "Hall" },
  { id: "plate", vi: "Plate", en: "Plate" },
  { id: "cathedral", vi: "Nhà thờ", en: "Cathedral" },
];

const QUALITY_OPTIONS: Array<{
  id: StreamAudioQuality;
  label: string;
  viDesc: string;
  enDesc: string;
}> = [
  {
    id: "low",
    label: "Low · 66 kbps",
    viDesc: "Opus tiết kiệm băng thông",
    enDesc: "Opus data saver",
  },
  {
    id: "medium",
    label: "Medium · 129 kbps",
    viDesc: "Opus tiêu chuẩn ổn định",
    enDesc: "Balanced Opus standard",
  },
  {
    id: "high_opus",
    label: "High · 256 kbps Opus",
    viDesc: "Tối ưu chất lượng (Premium cookies nếu có)",
    enDesc: "High quality Opus (Premium cookies if signed in)",
  },
  {
    id: "high_aac",
    label: "High · 256 kbps AAC",
    viDesc: "AAC tương thích cao",
    enDesc: "High compatibility AAC",
  },
];

export function SoundStudioControl({
  tone = "dock",
}: {
  tone?: "dock" | "theme";
}) {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const eqEnabled = useAudioDspStore((s) => s.eqEnabled);
  const preampDb = useAudioDspStore((s) => s.preampDb);
  const presetId = useAudioDspStore((s) => s.presetId);
  const bands = useAudioDspStore((s) => s.bands);
  const autoeqProfileName = useAudioDspStore((s) => s.autoeqProfileName);
  const spatialEnabled = useAudioDspStore((s) => s.spatialEnabled);
  const spatialWidth = useAudioDspStore((s) => s.spatialWidth);
  const balance = useAudioDspStore((s) => s.balance);
  const loudnessEnabled = useAudioDspStore((s) => s.loudnessEnabled);
  const softFadeEnabled = useAudioDspStore((s) => s.softFadeEnabled);

  const eightDEnabled = useAudioDspStore((s) => s.eightDEnabled);
  const eightDDirection = useAudioDspStore((s) => s.eightDDirection);
  const eightDPeriodSec = useAudioDspStore((s) => s.eightDPeriodSec);

  const reverbEnabled = useAudioDspStore((s) => s.reverbEnabled);
  const reverbPreset = useAudioDspStore((s) => s.reverbPreset);
  const reverbMix = useAudioDspStore((s) => s.reverbMix);

  const delayEnabled = useAudioDspStore((s) => s.delayEnabled);
  const delayTimeMs = useAudioDspStore((s) => s.delayTimeMs);
  const delayFeedback = useAudioDspStore((s) => s.delayFeedback);
  const delayMix = useAudioDspStore((s) => s.delayMix);

  const audioQuality = useAudioDspStore((s) => s.audioQuality);
  const directAudioEnabled = useAudioDspStore((s) => s.directAudioEnabled);
  const preferVideoPlayback = useAudioDspStore((s) => s.preferVideoPlayback);
  const sponsorBlockEnabled = useAudioDspStore((s) => s.sponsorBlockEnabled);
  const sponsorBlockCategories = useAudioDspStore(
    (s) => s.sponsorBlockCategories,
  );

  const dspActiveForCurrentTrack = useAudioDspStore(
    (s) => s.dspActiveForCurrentTrack,
  );
  const activeStreamInfo = useAudioDspStore((s) => s.activeStreamInfo);
  const activeSponsorSegments = useAudioDspStore(
    (s) => s.activeSponsorSegments,
  );
  const lastSkippedSegmentLabel = useAudioDspStore(
    (s) => s.lastSkippedSegmentLabel,
  );

  const hydrate = useAudioDspStore((s) => s.hydrate);
  const setEqEnabled = useAudioDspStore((s) => s.setEqEnabled);
  const setPreampDb = useAudioDspStore((s) => s.setPreampDb);
  const setPreset = useAudioDspStore((s) => s.setPreset);
  const setBandGain = useAudioDspStore((s) => s.setBandGain);
  const applyAutoEqProfile = useAudioDspStore((s) => s.applyAutoEqProfile);
  const setSpatialEnabled = useAudioDspStore((s) => s.setSpatialEnabled);
  const setSpatialWidth = useAudioDspStore((s) => s.setSpatialWidth);
  const setBalance = useAudioDspStore((s) => s.setBalance);
  const setLoudnessEnabled = useAudioDspStore((s) => s.setLoudnessEnabled);
  const setSoftFadeEnabled = useAudioDspStore((s) => s.setSoftFadeEnabled);
  const setEightDEnabled = useAudioDspStore((s) => s.setEightDEnabled);
  const setEightDDirection = useAudioDspStore((s) => s.setEightDDirection);
  const setEightDPeriodSec = useAudioDspStore((s) => s.setEightDPeriodSec);
  const setReverbEnabled = useAudioDspStore((s) => s.setReverbEnabled);
  const setReverbPreset = useAudioDspStore((s) => s.setReverbPreset);
  const setReverbMix = useAudioDspStore((s) => s.setReverbMix);
  const setDelayEnabled = useAudioDspStore((s) => s.setDelayEnabled);
  const setDelayTimeMs = useAudioDspStore((s) => s.setDelayTimeMs);
  const setDelayFeedback = useAudioDspStore((s) => s.setDelayFeedback);
  const setDelayMix = useAudioDspStore((s) => s.setDelayMix);
  const setAudioQuality = useAudioDspStore((s) => s.setAudioQuality);
  const setDirectAudioEnabled = useAudioDspStore(
    (s) => s.setDirectAudioEnabled,
  );
  const setPreferVideoPlayback = useAudioDspStore(
    (s) => s.setPreferVideoPlayback,
  );
  const setSponsorBlockEnabled = useAudioDspStore(
    (s) => s.setSponsorBlockEnabled,
  );
  const toggleSponsorBlockCategory = useAudioDspStore(
    (s) => s.toggleSponsorBlockCategory,
  );
  const resetEffects = useAudioDspStore((s) => s.resetEffects);
  const resetEq = useAudioDspStore((s) => s.resetEq);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>("fx");

  const [autoeqQuery, setAutoeqQuery] = useState("");
  const [autoeqResults, setAutoeqResults] = useState<AutoEqSearchResult[]>([]);
  const [autoeqLoading, setAutoeqLoading] = useState(false);
  const [autoeqError, setAutoeqError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [popoverBox, setPopoverBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    transformOrigin: string;
  } | null>(null);

  const tabIndex = activeTab === "fx" ? 0 : activeTab === "eq" ? 1 : 2;

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setPopoverBox(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 10;
    const panelWidth = Math.min(404, vw - margin * 2);
    const spaceAbove = rect.top - margin - gap;
    const spaceBelow = vh - rect.bottom - margin - gap;
    const openUpward = spaceAbove >= 260 || spaceAbove >= spaceBelow;
    const availHeight = openUpward ? spaceAbove : spaceBelow;
    const panelHeight = Math.max(240, Math.min(580, availHeight));

    const left = Math.max(
      margin,
      Math.min(vw - panelWidth - margin, rect.right - panelWidth),
    );
    const top = openUpward
      ? Math.max(margin, rect.top - gap - panelHeight)
      : Math.min(vh - panelHeight - margin, rect.bottom + gap);

    setPopoverBox({
      left,
      top,
      width: panelWidth,
      height: panelHeight,
      transformOrigin: openUpward ? "bottom right" : "top right",
    });
  }, []);

  const hasAnyActiveFx =
    eightDEnabled ||
    reverbEnabled ||
    delayEnabled ||
    spatialEnabled ||
    loudnessEnabled ||
    Math.abs(balance) > 0.01 ||
    (eqEnabled &&
      (Math.abs(preampDb) > 0.05 || bands.some((b) => Math.abs(b) > 0.05)));

  const dspDisabledByPref = !directAudioEnabled || preferVideoPlayback;
  const isDspBypassed =
    dspDisabledByPref || (Boolean(currentTrack) && !dspActiveForCurrentTrack);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), 185);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    updatePopoverPosition();
    const onViewportChange = (event?: Event) => {
      if (
        event?.target instanceof Node &&
        dialogRef.current?.contains(event.target)
      ) {
        return;
      }
      updatePopoverPosition();
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        dialogRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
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
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, updatePopoverPosition]);

  const handleAutoEqSearch = async () => {
    const trimmed = autoeqQuery.trim();
    if (!trimmed) {
      setAutoeqResults([]);
      setAutoeqError(null);
      return;
    }
    setAutoeqLoading(true);
    setAutoeqError(null);
    try {
      const results = await searchAutoEqProfiles(trimmed, 12);
      setAutoeqResults(results);
      if (results.length === 0) {
        setAutoeqError(
          isVi
            ? "Không tìm thấy tai nghe phù hợp hoặc tính năng cần Desktop Tauri."
            : "No matching AutoEQ profile found.",
        );
      }
    } catch {
      setAutoeqError(
        isVi ? "Không thể tải danh sách AutoEQ." : "Failed to search AutoEQ.",
      );
    } finally {
      setAutoeqLoading(false);
    }
  };

  const handleSelectAutoEq = async (item: AutoEqSearchResult) => {
    setAutoeqLoading(true);
    setAutoeqError(null);
    try {
      const profile = await fetchAutoEqProfile(item.path, item.name);
      if (profile) {
        applyAutoEqProfile(profile);
      } else {
        setAutoeqError(
          isVi
            ? "Không thể đọc thông số EQ cho tai nghe này."
            : "Could not load EQ parameters for this profile.",
        );
      }
    } finally {
      setAutoeqLoading(false);
    }
  };

  const popoverNode = rendered ? (
    <div
      ref={dialogRef}
      role={open ? "dialog" : undefined}
      aria-label={
        open ? (isVi ? "Studio Âm thanh" : "Sound Studio") : undefined
      }
      aria-hidden={!open || undefined}
      data-state={open ? "open" : "closed"}
      style={
        popoverBox
          ? {
              left: `${popoverBox.left}px`,
              top: `${popoverBox.top}px`,
              width: `${popoverBox.width}px`,
              height: `${popoverBox.height}px`,
              transformOrigin: popoverBox.transformOrigin,
            }
          : undefined
      }
      onAnimationEnd={(e) => {
        if (!open && e.target === e.currentTarget) {
          setRendered(false);
        }
      }}
      className={cn(
        "fixed z-[80] flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.58)] backdrop-blur-2xl",
        !popoverBox &&
          "inset-x-3 bottom-20 mx-auto h-[540px] max-h-[calc(100vh-110px)] w-auto max-w-[404px]",
        open
          ? "animate-popover-enter"
          : "animate-popover-exit pointer-events-none",
      )}
    >
      {/* Header (always pinned) */}
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-[var(--accent)]" />
          <h3 className="text-[13.5px] font-semibold">
            {isVi ? "Studio Âm thanh" : "Sound Studio"}
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          {activeStreamInfo ? (
            <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
              {activeStreamInfo.codec.toUpperCase()}{" "}
              {activeStreamInfo.bitrateKbps}k
            </span>
          ) : dspActiveForCurrentTrack ? (
            <span className="rounded-full bg-[var(--status-positive)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--status-positive)]">
              DSP On
            </span>
          ) : isDspBypassed ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
              {isVi ? "IFrame · Tắt DSP" : "IFrame · No DSP"}
            </span>
          ) : null}

          <button
            type="button"
            title={
              isVi
                ? "Đặt lại toàn bộ hiệu ứng & EQ"
                : "Reset all effects & EQ"
            }
            aria-label={
              isVi
                ? "Đặt lại toàn bộ hiệu ứng & EQ"
                : "Reset all effects & EQ"
            }
            onClick={() => {
              resetEffects();
              resetEq?.();
            }}
            className="mussy-focus-ring flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw size={12.5} />
          </button>
        </div>
      </div>

      {/* Sliding Segmented Tabs (always pinned) */}
      <div
        role="tablist"
        aria-label={isVi ? "Mục Sound Studio" : "Sound Studio Sections"}
        className="relative mb-3 grid shrink-0 grid-cols-3 rounded-xl bg-[var(--bg-raised)]/80 p-1 text-[11.5px] font-medium"
      >
        <span
          aria-hidden="true"
          data-testid="sound-studio-tab-indicator"
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--bg-card)] shadow-sm transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none"
          style={{
            transform: `translate3d(${tabIndex * 100}%, 0, 0)`,
          }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "fx"}
          onClick={() => setActiveTab("fx")}
          className={cn(
            "mussy-focus-ring relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-[color,transform] duration-[var(--duration-fast)] active:scale-95",
            activeTab === "fx"
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
          )}
        >
          <Waves size={12.5} />
          <span>{isVi ? "8D & Hiệu ứng" : "8D & FX"}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "eq"}
          onClick={() => setActiveTab("eq")}
          className={cn(
            "mussy-focus-ring relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-[color,transform] duration-[var(--duration-fast)] active:scale-95",
            activeTab === "eq"
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
          )}
        >
          <SlidersHorizontal size={12.5} />
          <span>{isVi ? "10-Band EQ" : "10-Band EQ"}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "stream"}
          onClick={() => setActiveTab("stream")}
          className={cn(
            "mussy-focus-ring relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-[color,transform] duration-[var(--duration-fast)] active:scale-95",
            activeTab === "stream"
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
          )}
        >
          <Radio size={12.5} />
          <span>{isVi ? "Stream & Skip" : "Stream & Skip"}</span>
        </button>
      </div>

      {/* Horizontal Sliding Tab Viewport (fixed height, per-tab scroll) */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          data-testid="sound-studio-tab-track"
          className="flex h-full w-[300%] transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none"
          style={{
            transform: `translate3d(-${(tabIndex * 100) / 3}%, 0, 0)`,
          }}
        >
          {/* Tab 1: 8D & FX */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "fx" || undefined}
            inert={activeTab !== "fx" ? true : undefined}
            className={cn(
              "h-full w-1/3 min-w-0 space-y-2.5 overflow-y-auto overflow-x-hidden pr-1 pb-2.5 text-[12px] [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin] transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
              activeTab === "fx"
                ? "opacity-100 scale-100 blur-0"
                : "pointer-events-none opacity-0 scale-[0.97] blur-[2px]",
            )}
          >
              {isDspBypassed ? (
                <div
                  role="status"
                  data-testid="dsp-bypassed-banner"
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300"
                >
                  <span>
                    {dspDisabledByPref
                      ? isVi
                        ? "DSP đang tạm tắt vì chế độ YouTube IFrame đang bật."
                        : "DSP is bypassed while YouTube IFrame mode is enabled."
                      : isVi
                        ? "Bài này đang phát qua YouTube IFrame — 8D & hiệu ứng tạm không áp dụng."
                        : "This track fell back to YouTube IFrame — 8D & FX are temporarily bypassed."}
                  </span>
                  {dspDisabledByPref ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDirectAudioEnabled(true);
                        setPreferVideoPlayback(false);
                      }}
                      className="shrink-0 rounded-md bg-amber-500/20 px-2 py-1 text-[10.5px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/30"
                    >
                      {isVi ? "Bật DSP" : "Enable DSP"}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {/* 8D Audio Card */}
              <div
                className={cn(
                  "rounded-xl border p-3 transition-colors",
                  eightDEnabled
                    ? "border-[var(--accent)]/45 bg-[var(--accent)]/8"
                    : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/35",
                )}
              >
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <Headphones size={13.5} className="text-[var(--accent)]" />
                      <span>8D Audio</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {isVi
                        ? "Âm thanh xoay quanh đầu · Tốt nhất với tai nghe"
                        : "360° head-shadow rotation · Best with headphones"}
                    </p>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={eightDEnabled}
                    onChange={(checked) => setEightDEnabled(checked)}
                  />
                </label>

                {eightDEnabled ? (
                  <div className="animate-track-fade mt-2.5 space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {isVi ? "Hướng xoay" : "Direction"}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setEightDDirection("left_to_right")}
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
                            eightDDirection === "left_to_right"
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-raised)] text-[var(--text-secondary)]",
                          )}
                        >
                          {isVi ? "Trái → Phải" : "L → R"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEightDDirection("right_to_left")}
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
                            eightDDirection === "right_to_left"
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-raised)] text-[var(--text-secondary)]",
                          )}
                        >
                          {isVi ? "Phải → Trái" : "R → L"}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{isVi ? "Tốc độ vòng quay" : "Rotation speed"}</span>
                        <span className="font-mono-time text-[var(--text-primary)]">
                          {eightDPeriodSec.toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={isVi ? "Chu kỳ xoay 8D" : "8D Rotation period"}
                        min={3}
                        max={30}
                        step={0.5}
                        value={eightDPeriodSec}
                        onChange={(e) =>
                          setEightDPeriodSec(Number(e.target.value))
                        }
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Convolution Reverb Card */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/35 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {isVi ? "Độ vang (Convolution Reverb)" : "Convolution Reverb"}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {isVi
                        ? "Không gian phòng, hội trường hoặc nhà thờ"
                        : "Room, concert hall, plate or cathedral space"}
                    </p>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={reverbEnabled}
                    onChange={(checked) => setReverbEnabled(checked)}
                  />
                </label>

                {reverbEnabled ? (
                  <div className="mt-2.5 space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="grid grid-cols-4 gap-1">
                      {REVERB_PRESET_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setReverbPreset(opt.id)}
                          className={cn(
                            "rounded-md px-1.5 py-1 text-[10.5px] font-medium transition-colors",
                            reverbPreset === opt.id
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          {isVi ? opt.vi : opt.en}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{isVi ? "Cường độ vang" : "Reverb Mix"}</span>
                        <span className="font-mono-time text-[var(--text-primary)]">
                          {Math.round(reverbMix * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={isVi ? "Mức độ vang" : "Reverb Mix"}
                        min={0}
                        max={1}
                        step={0.02}
                        value={reverbMix}
                        onChange={(e) => setReverbMix(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Delay / Echo Card */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/35 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {isVi ? "Độ trễ (Delay / Echo)" : "Delay / Echo"}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {isVi
                        ? "Tiếng vọng ấm có lọc dải cao"
                        : "Warm damped rhythmic echo repeats"}
                    </p>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={delayEnabled}
                    onChange={(checked) => setDelayEnabled(checked)}
                  />
                </label>

                {delayEnabled ? (
                  <div className="mt-2.5 space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{isVi ? "Thời gian trễ" : "Delay Time"}</span>
                        <span className="font-mono-time text-[var(--text-primary)]">
                          {Math.round(delayTimeMs)} ms
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={isVi ? "Thời gian trễ" : "Delay Time"}
                        min={20}
                        max={1200}
                        step={10}
                        value={delayTimeMs}
                        onChange={(e) => setDelayTimeMs(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{isVi ? "Lặp lại" : "Feedback"}</span>
                          <span className="font-mono-time">
                            {Math.round(delayFeedback * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label={isVi ? "Độ lặp Echo" : "Delay Feedback"}
                          min={0}
                          max={0.85}
                          step={0.02}
                          value={delayFeedback}
                          onChange={(e) =>
                            setDelayFeedback(Number(e.target.value))
                          }
                          className="w-full accent-[var(--accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>Mix</span>
                          <span className="font-mono-time">
                            {Math.round(delayMix * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label={isVi ? "Mức độ Echo" : "Delay Mix"}
                          min={0}
                          max={1}
                          step={0.02}
                          value={delayMix}
                          onChange={(e) => setDelayMix(Number(e.target.value))}
                          className="w-full accent-[var(--accent)]"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Spatial & Dynamics */}
              <div className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/25 p-3">
                <label className="group flex cursor-pointer items-center justify-between gap-3">
                  <span className="text-[var(--text-secondary)]">
                    {isVi ? "Mở rộng sân khấu (Spatial Width)" : "Spatial Stage Width"}
                  </span>
                  <CircleCheck
                    size="sm"
                    checked={spatialEnabled}
                    onChange={(checked) => setSpatialEnabled(checked)}
                  />
                </label>

                {spatialEnabled ? (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{isVi ? "Độ rộng Stereo" : "Width"}</span>
                      <span className="font-mono-time">
                        {spatialWidth.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label={isVi ? "Độ rộng sân khấu" : "Spatial Width"}
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={spatialWidth}
                      onChange={(e) => setSpatialWidth(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                ) : null}

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>{isVi ? "Cân bằng Trái / Phải" : "L / R Balance"}</span>
                    <span className="font-mono-time">
                      {balance === 0
                        ? "Center"
                        : balance < 0
                          ? `L ${Math.round(Math.abs(balance) * 100)}%`
                          : `R ${Math.round(balance * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={isVi ? "Cân bằng Trái Phải" : "Stereo Balance"}
                    min={-1}
                    max={1}
                    step={0.05}
                    value={balance}
                    onChange={(e) => setBalance(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <label className="group flex cursor-pointer items-center justify-between gap-3 pt-1">
                  <span className="text-[var(--text-secondary)]">
                    {isVi
                      ? "Cân bằng âm lượng & Chống vỡ tiếng"
                      : "Loudness & Anti-Clipping Limiter"}
                  </span>
                  <CircleCheck
                    size="sm"
                    checked={loudnessEnabled}
                    onChange={(checked) => setLoudnessEnabled(checked)}
                  />
                </label>

                <label className="group flex cursor-pointer items-center justify-between gap-3">
                  <span className="text-[var(--text-secondary)]">
                    {isVi
                      ? "Chuyển êm khi Phát / Tạm dừng"
                      : "Soft Play / Pause Fade"}
                  </span>
                  <CircleCheck
                    size="sm"
                    checked={softFadeEnabled}
                    onChange={(checked) => setSoftFadeEnabled(checked)}
                  />
                </label>
              </div>
          </div>

          {/* Tab 2: 10-Band EQ & AutoEQ */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "eq" || undefined}
            inert={activeTab !== "eq" ? true : undefined}
            className={cn(
              "h-full w-1/3 min-w-0 space-y-3 overflow-y-auto overflow-x-hidden px-1 pb-2.5 text-[12px] [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin] transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
              activeTab === "eq"
                ? "opacity-100 scale-100 blur-0"
                : "pointer-events-none opacity-0 scale-[0.97] blur-[2px]",
            )}
          >
              {isDspBypassed ? (
                <div
                  role="status"
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300"
                >
                  <span>
                    {dspDisabledByPref
                      ? isVi
                        ? "EQ đang tạm tắt vì chế độ YouTube IFrame đang bật."
                        : "EQ is bypassed while YouTube IFrame mode is enabled."
                      : isVi
                        ? "Bài này đang phát qua YouTube IFrame — 10-Band EQ tạm không áp dụng."
                        : "Current track uses YouTube IFrame fallback — 10-Band EQ is bypassed."}
                  </span>
                  {dspDisabledByPref ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDirectAudioEnabled(true);
                        setPreferVideoPlayback(false);
                      }}
                      className="shrink-0 rounded-md bg-amber-500/20 px-2 py-1 text-[10.5px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/30"
                    >
                      {isVi ? "Bật DSP" : "Enable DSP"}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <CircleCheck
                    size="sm"
                    checked={eqEnabled}
                    onChange={(checked) => setEqEnabled(checked)}
                  />
                  <span>
                    {isVi ? "Bộ chỉnh âm 10 dải tần" : "10-Band Graphic EQ"}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPreset("flat");
                    setPreampDb(0);
                  }}
                  className="rounded-md bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {isVi ? "Đưa về 0 dB" : "Flatten"}
                </button>
              </div>

              {/* Preamp */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/30 px-3 py-2">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Preamp</span>
                  <span className="font-mono-time text-[var(--text-primary)]">
                    {preampDb > 0 ? `+${preampDb.toFixed(1)}` : preampDb.toFixed(1)}{" "}
                    dB
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="EQ Preamp"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={preampDb}
                  disabled={!eqEnabled}
                  onChange={(e) => setPreampDb(Number(e.target.value))}
                  className="w-full accent-[var(--accent)] disabled:opacity-45"
                />
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-1">
                {STATIC_PRESET_OPTIONS.map((p) => {
                  const selected = presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPreset(p.id)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                        selected
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {isVi ? p.vi : p.en}
                    </button>
                  );
                })}
                {presetId === "autoeq" && autoeqProfileName ? (
                  <span className="rounded-full bg-[var(--accent)]/20 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]">
                    AutoEQ: {autoeqProfileName}
                  </span>
                ) : null}
              </div>

              {/* 10 Vertical Band Faders */}
              <div className="grid grid-cols-10 gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/35 px-1.5 py-2.5">
                {EQ_BAND_LABELS.map((label, idx) => {
                  const gain = bands[idx] ?? 0;
                  return (
                    <div
                      key={label}
                      className="flex flex-col items-center gap-1"
                    >
                      <span className="font-mono-time text-[9.5px] text-[var(--text-secondary)]">
                        {gain > 0 ? `+${gain.toFixed(0)}` : gain.toFixed(0)}
                      </span>
                      <div className="flex h-24 w-7 items-center justify-center overflow-hidden">
                        <input
                          type="range"
                          aria-label={`${label} Hz`}
                          min={-12}
                          max={12}
                          step={0.5}
                          value={gain}
                          disabled={!eqEnabled}
                          onChange={(e) =>
                            setBandGain(idx, Number(e.target.value))
                          }
                          className="h-4 w-20 -rotate-90 cursor-pointer accent-[var(--accent)] disabled:opacity-45"
                        />
                      </div>
                      <span className="text-[9.5px] font-medium text-[var(--text-muted)]">
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* AutoEQ Search */}
              <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/30 p-2.5">
                <p className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                  AutoEQ {isVi ? "(Theo mẫu tai nghe)" : "(Headphone Target)"}
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={autoeqQuery}
                    onChange={(e) => setAutoeqQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAutoEqSearch();
                      }
                    }}
                    placeholder={
                      isVi
                        ? "VD: Sony XM4, AirPods Pro, HD600..."
                        : "e.g. Sony XM4, AirPods Pro, HD600..."
                    }
                    className="h-8 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-[11.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAutoEqSearch()}
                    disabled={autoeqLoading}
                    aria-label={isVi ? "Tìm AutoEQ" : "Search AutoEQ"}
                    className="mussy-focus-ring flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-medium text-white disabled:opacity-50"
                  >
                    <Search size={12} />
                    <span>{autoeqLoading ? "..." : isVi ? "Tìm" : "Find"}</span>
                  </button>
                </div>

                {autoeqError ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {autoeqError}
                  </p>
                ) : null}

                {autoeqResults.length > 0 ? (
                  <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                    {autoeqResults.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => void handleSelectAutoEq(item)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] transition-colors hover:bg-[var(--bg-card)]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] text-[var(--text-muted)]">
                          {item.source}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
          </div>

          {/* Tab 3: Quality & SponsorBlock */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "stream" || undefined}
            inert={activeTab !== "stream" ? true : undefined}
            className={cn(
              "h-full w-1/3 min-w-0 space-y-3 overflow-y-auto overflow-x-hidden pl-1 pr-1 pb-2.5 text-[12px] [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin] transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
              activeTab === "stream"
                ? "opacity-100 scale-100 blur-0"
                : "pointer-events-none opacity-0 scale-[0.97] blur-[2px]",
            )}
          >
              {/* Audio Quality */}
              <div className="space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">
                  {isVi ? "Chất lượng phát trực tuyến" : "Streaming Audio Quality"}
                </p>
                <div className="space-y-1">
                  {QUALITY_OPTIONS.map((q) => {
                    const active = audioQuality === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setAudioQuality(q.id)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors",
                          active
                            ? "border-[var(--accent)]/60 bg-[var(--accent)]/12"
                            : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/30 hover:bg-[var(--bg-raised)]/60",
                        )}
                      >
                        <div>
                          <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                            {q.label}
                          </p>
                          <p className="text-[10.5px] text-[var(--text-muted)]">
                            {isVi ? q.viDesc : q.enDesc}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "h-2.5 w-2.5 rounded-full border",
                            active
                              ? "border-[var(--accent)] bg-[var(--accent)]"
                              : "border-[var(--text-muted)]",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Playback routing mode */}
              <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/30 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">
                      {isVi
                        ? "Luồng âm thanh trực tiếp (Hỗ trợ 8D & EQ)"
                        : "Direct Audio Stream (Enables 8D & EQ)"}
                    </p>
                    <p className="text-[10.5px] text-[var(--text-muted)]">
                      {isVi
                        ? "Tự động chuyển IFrame nếu bài hát yêu cầu DRM"
                        : "Auto-fallbacks to YouTube IFrame if stream is restricted"}
                    </p>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={directAudioEnabled}
                    onChange={(checked) => setDirectAudioEnabled(checked)}
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">
                      {isVi
                        ? "Chế độ tương thích YouTube IFrame"
                        : "YouTube IFrame Compatibility Mode"}
                    </p>
                    <p className="text-[10.5px] text-[var(--text-muted)]">
                      {isVi
                        ? "Luôn phát qua trình phát nhúng YouTube (tạm tắt 8D & EQ)"
                        : "Always use embedded YouTube player (disables 8D & EQ)"}
                    </p>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={preferVideoPlayback}
                    onChange={(checked) => setPreferVideoPlayback(checked)}
                  />
                </label>
              </div>

              {/* SponsorBlock */}
              <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/30 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-[var(--accent)]" />
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">
                        SponsorBlock
                      </p>
                      <p className="text-[10.5px] text-[var(--text-muted)]">
                        {isVi
                          ? "Tự bỏ qua tài trợ, intro, outro, đoạn ngoài nhạc"
                          : "Auto-skip sponsors, intros, outros & non-music"}
                      </p>
                    </div>
                  </div>
                  <CircleCheck
                    size="sm"
                    checked={sponsorBlockEnabled}
                    onChange={(checked) => setSponsorBlockEnabled(checked)}
                  />
                </label>

                {lastSkippedSegmentLabel ? (
                  <p className="text-[10.5px] text-[var(--status-positive)]">
                    {isVi ? "Vừa bỏ qua: " : "Skipped: "}
                    {SPONSORBLOCK_CATEGORY_LABELS[lastSkippedSegmentLabel]?.[
                      isVi ? "vi" : "en"
                    ] ?? lastSkippedSegmentLabel}
                  </p>
                ) : activeSponsorSegments.length > 0 ? (
                  <p className="text-[10.5px] text-[var(--text-muted)]">
                    {isVi
                      ? `Đã tải ${activeSponsorSegments.length} phân đoạn bỏ qua cho bài này`
                      : `${activeSponsorSegments.length} SponsorBlock segments loaded`}
                  </p>
                ) : null}

                {sponsorBlockEnabled ? (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {ALL_SPONSORBLOCK_CATEGORIES.map((cat) => {
                      const active = sponsorBlockCategories.includes(cat);
                      const label =
                        SPONSORBLOCK_CATEGORY_LABELS[cat]?.[
                          isVi ? "vi" : "en"
                        ] ?? cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSponsorBlockCategory(cat)}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors",
                            active
                              ? "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                              : "border-transparent bg-[var(--bg-card)]/40 text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                          )}
                        >
                          <span className="truncate">{label}</span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors",
                              active
                                ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                                : "border-[var(--border-hairline)] text-transparent",
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full transition-colors",
                                active ? "bg-[var(--accent)]" : "bg-transparent",
                              )}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={isVi ? "Cài đặt âm thanh" : "Audio settings"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={isVi ? "Cài đặt âm thanh" : "Audio settings"}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "mussy-focus-ring relative flex h-8 w-8 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-90",
          tone === "dock"
            ? open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--dock-text-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
            : open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
        )}
      >
        <SlidersHorizontal size={15} strokeWidth={1.85} />
        {hasAnyActiveFx ? (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)] shadow-[0_0_6px_var(--accent)]"
          />
        ) : null}
      </button>

      {popoverNode
        ? typeof document !== "undefined"
          ? createPortal(popoverNode, document.body)
          : popoverNode
        : null}
    </div>
  );
}
