"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Disc3,
  Download,
  RotateCw,
  Sparkles,
  Sticker,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  RECAP_STICKER_PACK,
  RECAP_THEMES,
  exportRecapCardToPngBlob,
  type PlacedSticker,
  type RecapThemeId,
} from "@/lib/recap/sticker-pack";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import {
  computeRecapSummary,
  useListeningStatsStore,
  type RecapRange,
} from "@/stores/listening-stats-store";
import { useUserLibraryStore } from "@/stores/user-library-store";

export function RecapPage() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const { toast } = useToast();

  const hydrateStats = useListeningStatsStore((s) => s.hydrate);
  const events = useListeningStatsStore((s) => s.events);
  const clearStats = useListeningStatsStore((s) => s.clearStats);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);

  useEffect(() => {
    hydrateStats();
  }, [hydrateStats]);

  const [range, setRange] = useState<RecapRange>("30d");
  const [themeId, setThemeId] = useState<RecapThemeId>("ember");
  const [stickers, setStickers] = useState<PlacedSticker[]>([
    {
      uid: "init-1",
      stickerId: "stamp-repeat",
      xPct: 78,
      yPct: 16,
      rotation: 8,
      scale: 0.92,
    },
    {
      uid: "init-2",
      stickerId: "vinyl",
      xPct: 86,
      yPct: 88,
      rotation: -10,
      scale: 0.95,
    },
  ]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ uid: string } | null>(null);

  const fallbackTracks = useMemo(
    () => (recentlyPlayed.length > 0 ? recentlyPlayed : likedTracks),
    [recentlyPlayed, likedTracks],
  );

  const summary = useMemo(
    () => computeRecapSummary(events, range, fallbackTracks),
    [events, range, fallbackTracks],
  );

  const theme = RECAP_THEMES[themeId];
  const rangeLabel =
    range === "7d"
      ? isVi
        ? "7 NGÀY QUA"
        : "LAST 7 DAYS"
      : range === "30d"
        ? isVi
          ? "30 NGÀY QUA"
          : "LAST 30 DAYS"
        : isVi
          ? "TẤT CẢ THỜI GIAN"
          : "ALL TIME";

  const addSticker = (stickerId: string) => {
    const uid = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = (stickers.length % 5) * 6;
    setStickers((prev) => [
      ...prev,
      {
        uid,
        stickerId,
        xPct: 24 + offset,
        yPct: 24 + offset,
        rotation: (stickers.length % 2 === 0 ? -1 : 1) * 6,
        scale: 1,
      },
    ]);
    setSelectedUid(uid);
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = draggingRef.current;
      const card = cardRef.current;
      if (!drag || !card) return;
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const xPct = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.min(92, Math.max(8, ((e.clientY - rect.top) / rect.height) * 100));
      setStickers((prev) =>
        prev.map((s) => (s.uid === drag.uid ? { ...s, xPct, yPct } : s)),
      );
    };
    const onPointerUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const blob = await exportRecapCardToPngBlob({
        summary,
        theme,
        rangeLabel,
        isVi,
        stickers,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mussy-recap-${range}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: isVi ? "Đã lưu thẻ Mussy Recap PNG!" : "Saved Mussy Recap PNG!",
        tone: "positive",
      });
    } catch {
      toast({
        title: isVi ? "Không thể xuất ảnh PNG." : "Failed to export PNG.",
        tone: "negative",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPng = async () => {
    setExporting(true);
    try {
      const blob = await exportRecapCardToPngBlob({
        summary,
        theme,
        rangeLabel,
        isVi,
        stickers,
      });
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast({
          title: isVi
            ? "Đã copy ảnh thẻ vào clipboard!"
            : "Copied card image to clipboard!",
          tone: "positive",
        });
      } else {
        throw new Error("Clipboard unsupported");
      }
    } catch {
      toast({
        title: isVi
          ? "Trình duyệt chưa cho copy trực tiếp — hãy dùng nút Lưu PNG."
          : "Clipboard image copy unavailable — use Save PNG instead.",
        tone: "neutral",
      });
    } finally {
      setExporting(false);
    }
  };

  const totalMins = Math.max(1, Math.round(summary.totalSeconds / 60));
  const top1 = summary.topTracks[0];
  const top1Cover = upgradeArtworkUrl(top1?.coverUrl);

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            <Sparkles size={14} />
            <span>Mussy Recap Studio</span>
          </div>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
            {isVi ? "Thẻ gu nghe nhạc của bạn" : "Your Listening Recap Card"}
          </h1>
          <p className="text-[13.5px] text-[var(--text-secondary)]">
            {summary.isEstimated
              ? isVi
                ? "Đang xem trước từ thư viện gần đây — nghe thêm nhạc để tích lũy số liệu chính xác."
                : "Previewing from recent tracks — keep listening to build exact stats."
              : isVi
                ? "Trang trí nhãn dán theo ý thích rồi lưu hoặc copy khoe với bạn bè."
                : "Customize with stickers, then save or copy to share with friends."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={exporting}
            onClick={() => void handleCopyPng()}
          >
            <Copy size={14} />
            <span>{isVi ? "Copy ảnh" : "Copy Image"}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={exporting}
            onClick={() => void handleDownloadPng()}
          >
            <Download size={14} />
            <span>{isVi ? "Lưu PNG" : "Save PNG"}</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,440px)_1fr]">
        {/* Left: Interactive 4:5 Recap Card Preview */}
        <div className="flex justify-center">
          <div
            ref={cardRef}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSelectedUid(null);
            }}
            className="relative aspect-[4/5] w-full max-w-[420px] select-none overflow-hidden rounded-[26px] border border-white/15 p-6 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.65)]"
            style={{
              background: `linear-gradient(155deg, ${theme.bgStart} 0%, ${theme.bgMid} 52%, ${theme.bgEnd} 100%)`,
              color: theme.ink,
            }}
          >
            {/* Ambient Orbs */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -left-16 h-64 w-64 rounded-full blur-3xl"
              style={{ background: theme.glow }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -bottom-16 h-64 w-64 rounded-full blur-3xl"
              style={{ background: theme.glow }}
            />

            <div className="relative z-10 flex h-full flex-col justify-between">
              {/* Top Brand + Range */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold tracking-wider">
                  <span style={{ color: theme.accent }}>MUSSY RECAP</span>
                  <span style={{ color: theme.muted }}>{rangeLabel}</span>
                </div>
                <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">
                  {isVi ? summary.persona.vi : summary.persona.en}
                </h2>
                <p className="text-[11.5px] leading-snug" style={{ color: theme.muted }}>
                  {isVi ? summary.persona.descVi : summary.persona.descEn}
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  className="rounded-2xl px-3.5 py-2.5"
                  style={{ background: theme.cardBg }}
                >
                  <p className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>
                    {isVi ? "Thời gian nghe" : "Listening time"}
                  </p>
                  <p className="mt-0.5 text-[18px] font-extrabold">
                    {isVi ? `${totalMins} phút` : `${totalMins} mins`}
                  </p>
                </div>
                <div
                  className="rounded-2xl px-3.5 py-2.5"
                  style={{ background: theme.cardBg }}
                >
                  <p className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>
                    {isVi ? "Nghệ sĩ #1" : "Top Artist"}
                  </p>
                  <p className="mt-0.5 truncate text-[18px] font-extrabold">
                    {summary.topArtists[0]?.artistName ?? "Mussy"}
                  </p>
                </div>
              </div>

              {/* Top Track + Top 5 */}
              <div
                className="space-y-3 rounded-[20px] p-4"
                style={{ background: theme.cardBg }}
              >
                {top1 ? (
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-black/30 shadow-md">
                      {top1Cover ? (
                        <img
                          src={top1Cover}
                          alt={top1.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center opacity-40">
                          <Disc3 size={22} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
                        {isVi ? "Bài hát #1" : "Top Track"}
                      </p>
                      <p className="truncate text-[15px] font-extrabold leading-tight">
                        {top1.title}
                      </p>
                      <p className="truncate text-[11.5px]" style={{ color: theme.muted }}>
                        {top1.artistName}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="py-4 text-center text-[12px]" style={{ color: theme.muted }}>
                    {isVi ? "Chưa có dữ liệu bài hát." : "No track data yet."}
                  </p>
                )}

                <div className="space-y-1.5 border-t border-current/10 pt-2.5">
                  {summary.topTracks.map((tr, i) => (
                    <div
                      key={`${tr.trackId}-${i}`}
                      className="flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span
                          className="w-4 shrink-0 font-mono text-[11px] font-extrabold"
                          style={{ color: i === 0 ? theme.accent : theme.muted }}
                        >
                          0{i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold leading-tight">{tr.title}</p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10.5px]" style={{ color: theme.muted }}>
                        {Math.max(1, Math.round(tr.seconds / 60))}
                        {isVi ? "p" : "m"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] font-semibold" style={{ color: theme.muted }}>
                <span>mussy.app · Windows Hi-Fi Player</span>
                <span>{summary.peakHour}:00 peak</span>
              </div>
            </div>

            {/* Interactive Placed Stickers */}
            {stickers.map((st) => {
              const def = RECAP_STICKER_PACK.find((s) => s.id === st.stickerId);
              if (!def) return null;
              const isSelected = selectedUid === st.uid;
              return (
                <div
                  key={st.uid}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedUid(st.uid);
                    draggingRef.current = { uid: st.uid };
                  }}
                  style={{
                    left: `${st.xPct}%`,
                    top: `${st.yPct}%`,
                    transform: `translate(-50%, -50%) rotate(${st.rotation}deg) scale(${st.scale})`,
                  }}
                  className={cn(
                    "absolute z-30 cursor-grab select-none active:cursor-grabbing",
                    isSelected && "ring-2 ring-white/80 rounded-xl ring-offset-2 ring-offset-black/40",
                  )}
                >
                  {def.kind === "stamp" && def.text ? (
                    <span
                      className="inline-block rounded-lg px-2.5 py-1 text-[11px] font-black tracking-wider shadow-lg"
                      style={{ background: def.bg, color: def.color }}
                    >
                      {def.text}
                    </span>
                  ) : (
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-[20px] shadow-lg"
                      style={{ background: def.bg, color: def.color }}
                    >
                      {def.emojiOrIcon}
                    </span>
                  )}

                  {isSelected ? (
                    <div className="absolute -top-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/80 px-1.5 py-0.5 text-white shadow">
                      <button
                        type="button"
                        title={isVi ? "Xoay 15°" : "Rotate 15°"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          setStickers((prev) =>
                            prev.map((s) =>
                              s.uid === st.uid ? { ...s, rotation: s.rotation + 15 } : s,
                            ),
                          )
                        }
                        className="p-0.5 hover:text-[var(--accent)]"
                      >
                        <RotateCw size={10} />
                      </button>
                      <button
                        type="button"
                        title={isVi ? "Xóa nhãn dán" : "Remove sticker"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          setStickers((prev) => prev.filter((s) => s.uid !== st.uid))
                        }
                        className="p-0.5 hover:text-red-400"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Studio Controls */}
        <div className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
          {/* Range */}
          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isVi ? "Khoảng thời gian" : "Time Range"}
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "7d", vi: "7 ngày qua", en: "7 Days" },
                  { id: "30d", vi: "30 ngày qua", en: "30 Days" },
                  { id: "all", vi: "Tất cả", en: "All Time" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRange(item.id)}
                  className={cn(
                    "mussy-focus-ring cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors",
                    range === item.id
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {isVi ? item.vi : item.en}
                </button>
              ))}
            </div>
          </div>

          {/* Themes */}
          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isVi ? "Phong cách thẻ" : "Card Theme"}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.values(RECAP_THEMES).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className={cn(
                    "mussy-focus-ring flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-[12px] font-medium transition-colors",
                    themeId === th.id
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                    style={{
                      background: `linear-gradient(135deg, ${th.bgMid}, ${th.accent})`,
                    }}
                  />
                  <span className="truncate">{isVi ? th.vi : th.en}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Sticker Pack */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Sticker size={13} className="text-[var(--accent)]" />
                <span>{isVi ? "Pack Nhãn Dán (bấm để dán & kéo)" : "Sticker Pack (click & drag)"}</span>
              </div>
              {stickers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStickers([]);
                    setSelectedUid(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--status-negative)]"
                >
                  <Trash2 size={11} />
                  <span>{isVi ? "Xóa hết" : "Clear all"}</span>
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {RECAP_STICKER_PACK.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => addSticker(st.id)}
                  className="mussy-focus-ring flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)]/75 px-2 py-2.5 transition-[transform,border-color] duration-150 hover:border-[var(--accent)]/50 active:scale-95"
                >
                  {st.kind === "stamp" && st.text ? (
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider"
                      style={{ background: st.bg, color: st.color }}
                    >
                      {st.text}
                    </span>
                  ) : (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[15px]"
                      style={{ background: st.bg, color: st.color }}
                    >
                      {st.emojiOrIcon}
                    </span>
                  )}
                  <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                    {isVi ? st.labelVi : st.labelEn}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Reset Listening Stats */}
          {!summary.isEstimated ? (
            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-[11.5px] text-[var(--text-muted)]">
              <span>
                {isVi
                  ? `Đã ghi nhận ${summary.totalPlays} lượt phát (${totalMins} phút).`
                  : `Recorded ${summary.totalPlays} plays (${totalMins} mins).`}
              </span>
              <button
                type="button"
                onClick={() => {
                  clearStats();
                  toast({
                    title: isVi
                      ? "Đã đặt lại thống kê nghe nhạc."
                      : "Listening stats reset.",
                    tone: "neutral",
                  });
                }}
                className="cursor-pointer hover:text-[var(--status-negative)]"
              >
                {isVi ? "Đặt lại số liệu" : "Reset stats"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
