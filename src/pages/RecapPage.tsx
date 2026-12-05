"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Disc3, Download, Play, RotateCcw } from "lucide-react";
import { ListeningStatsCharts } from "@/components/recap/ListeningStatsCharts";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  GLOBAL_FEATURED_ARTISTS,
  VIETNAMESE_CURATED_TRACKS,
  VIETNAMESE_FEATURED_ARTISTS,
} from "@/lib/catalog/curated-youtube-catalog";
import {
  exportStatsSummaryToPngBlob,
  formatDurationCompact,
} from "@/lib/recap/stats-export";
import { Link } from "@/lib/router";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useTranslation } from "@/stores/language-store";
import {
  computeRecapSummary,
  useListeningStatsStore,
  type RecapRange,
  type RecapTopTrack,
} from "@/stores/listening-stats-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

function toPlayableTrack(
  topTrack: RecapTopTrack,
  lookup: Map<string, PlayerTrack>,
): PlayerTrack | null {
  const existing = lookup.get(topTrack.trackId);
  if (existing) return existing;

  const videoId =
    topTrack.externalVideoId ??
    (topTrack.trackId.startsWith("yt-")
      ? topTrack.trackId.slice(3)
      : topTrack.trackId.startsWith("yt_")
        ? topTrack.trackId.slice(3)
        : null);

  if (
    !videoId &&
    !topTrack.trackId.startsWith("local:") &&
    topTrack.sourceProvider !== "local"
  ) {
    return null;
  }

  return {
    id: topTrack.trackId,
    slug: topTrack.trackId,
    title: topTrack.title,
    artistId: null,
    artistName: topTrack.artistName,
    albumId: null,
    durationSec: topTrack.durationSec ?? 210,
    coverUrl: topTrack.coverUrl,
    audioSourceType: topTrack.audioSourceType ?? "youtube_embed",
    sourceProvider: topTrack.sourceProvider ?? "youtube_embed",
    licenseType: "youtube_official",
    externalVideoId: videoId,
    isDownloadable: false,
  };
}

export function RecapPage() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const { toast } = useToast();

  const hydrateStats = useListeningStatsStore((s) => s.hydrate);
  const events = useListeningStatsStore((s) => s.events);
  const dailyRollups = useListeningStatsStore((s) => s.dailyRollups);
  const sponsorSkips = useListeningStatsStore((s) => s.sponsorSkips);
  const clearStats = useListeningStatsStore((s) => s.clearStats);

  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const localTracks = useUserLibraryStore((s) => s.localTracks);

  const activeBands = useAudioDspStore((s) => s.bands);
  const activePreset = useAudioDspStore((s) => s.presetId);
  const activeAutoEqName = useAudioDspStore((s) => s.autoeqProfileName);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);

  useEffect(() => {
    hydrateStats();
  }, [hydrateStats]);

  const [range, setRange] = useState<RecapRange>("30d");
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [exporting, setExporting] = useState(false);

  const trackLookup = useMemo(() => {
    const map = new Map<string, PlayerTrack>();
    for (const pool of [
      recentlyPlayed,
      likedTracks,
      importedTracks,
      localTracks,
      VIETNAMESE_CURATED_TRACKS,
    ]) {
      for (const tr of pool) {
        if (tr?.id && !map.has(tr.id)) {
          map.set(tr.id, tr);
        }
      }
    }
    return map;
  }, [recentlyPlayed, likedTracks, importedTracks, localTracks]);

  const artistLookup = useMemo(() => {
    const map = new Map<
      string,
      { avatarUrl: string; browseId?: string }
    >();
    for (const artist of [
      ...VIETNAMESE_FEATURED_ARTISTS,
      ...GLOBAL_FEATURED_ARTISTS,
    ]) {
      map.set(artist.name.trim().toLowerCase(), {
        avatarUrl: artist.avatarUrl,
        browseId: artist.browseId,
      });
    }
    return map;
  }, []);

  const avatarUrlOnlyMap = useMemo(() => {
    const map = new Map<string, string>();
    artistLookup.forEach((v, k) => map.set(k, v.avatarUrl));
    return map;
  }, [artistLookup]);

  const fallbackTracks = useMemo(() => {
    const seen = new Set<string>();
    const out: PlayerTrack[] = [];
    for (const pool of [
      recentlyPlayed,
      likedTracks,
      importedTracks,
      VIETNAMESE_CURATED_TRACKS,
    ]) {
      for (const tr of pool) {
        if (!tr?.id || seen.has(tr.id)) continue;
        seen.add(tr.id);
        out.push(tr);
      }
    }
    return out;
  }, [recentlyPlayed, likedTracks, importedTracks]);

  const summary = useMemo(
    () =>
      computeRecapSummary(events, range, fallbackTracks, {
        dailyRollups,
        sponsorSkips,
        activeEqBands: activeBands,
        activeEqPreset: activePreset,
        activeAutoEqName,
      }),
    [
      events,
      range,
      fallbackTracks,
      dailyRollups,
      sponsorSkips,
      activeBands,
      activePreset,
      activeAutoEqName,
    ],
  );

  const rangeLabel = useMemo(() => {
    if (range === "7d") return isVi ? "7 ngày qua" : "Last 7 days";
    if (range === "30d") return isVi ? "30 ngày qua" : "Last 30 days";
    return isVi ? "Tất cả thời gian" : "All time";
  }, [isVi, range]);

  const playableQueue = useMemo(
    () =>
      summary.topTracks
        .map((t) => toPlayableTrack(t, trackLookup))
        .filter((t): t is PlayerTrack => t !== null),
    [summary.topTracks, trackLookup],
  );

  const handlePlayTopTrack = (tr: RecapTopTrack) => {
    const playable = toPlayableTrack(tr, trackLookup);
    if (!playable) return;
    if (currentTrack?.id === playable.id) {
      togglePlayPause();
      return;
    }
    const queue = playableQueue.length > 0 ? playableQueue : [playable];
    const startIdx = Math.max(
      0,
      queue.findIndex((item) => item.id === playable.id),
    );
    playTrack(playable, queue, startIdx);
  };

  const handlePlayArtistTopTrack = (artistName: string) => {
    const target = summary.topTracks.find(
      (t) =>
        t.artistName.trim().toLowerCase() === artistName.trim().toLowerCase(),
    );
    if (target) {
      handlePlayTopTrack(target);
    }
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const blob = await exportStatsSummaryToPngBlob({
        summary,
        rangeLabel,
        isVi,
        artistAvatarLookup: avatarUrlOnlyMap,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mussy-stats-${range}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: isVi
          ? "Đã lưu ảnh thống kê PNG!"
          : "Saved Listening Stats PNG!",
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

  const visibleTracks = showAllTracks
    ? summary.topTracks
    : summary.topTracks.slice(0, 5);
  const maxTrackSec = Math.max(1, summary.topTracks[0]?.seconds ?? 1);
  const top1 = summary.topTracks[0] ?? null;
  const top1Cover = upgradeArtworkUrl(top1?.coverUrl);
  const top1Playing =
    Boolean(top1) &&
    currentTrack?.id === top1?.trackId &&
    (status === "playing" || status === "loading");
  const topArtist = summary.topArtists[0] ?? null;
  const topArtistMeta = topArtist
    ? artistLookup.get(topArtist.artistName.trim().toLowerCase())
    : undefined;
  const topArtistAvatar =
    topArtistMeta?.avatarUrl ?? upgradeArtworkUrl(topArtist?.coverUrl);

  return (
    <div className="@container mx-auto max-w-[1120px] space-y-6 pb-20">
      {/* Header + Time Range Selector */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {isVi ? "Thống kê nghe nhạc" : "Listening Stats"}
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)]">
            {summary.isEstimated
              ? isVi
                ? "Đang hiển thị số liệu ước tính từ thư viện gần đây — bật nhạc để ghi nhận thống kê thực tế."
                : "Showing estimates from your recent library — play music to record real stats."
              : isVi
                ? `${summary.totalPlays} lượt phát · ${summary.uniqueTracks} bài hát · ${summary.uniqueArtists} nghệ sĩ`
                : `${summary.totalPlays} plays · ${summary.uniqueTracks} tracks · ${summary.uniqueArtists} artists`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={isVi ? "Khoảng thời gian" : "Time range"}
            className="inline-flex rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5"
          >
            {(
              [
                { id: "7d", vi: "7 ngày", en: "7 days" },
                { id: "30d", vi: "30 ngày", en: "30 days" },
                { id: "all", vi: "Tất cả", en: "All time" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={range === item.id}
                onClick={() => setRange(item.id)}
                className={cn(
                  "mussy-focus-ring cursor-pointer rounded-[8px] px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                  range === item.id
                    ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {isVi ? item.vi : item.en}
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            disabled={exporting}
            onClick={() => void handleExportPng()}
          >
            <Download size={14} />
            <span>{isVi ? "Xuất ảnh" : "Export"}</span>
          </Button>

          {!summary.isEstimated ? (
            <button
              type="button"
              title={isVi ? "Đặt lại số liệu" : "Reset stats"}
              aria-label={isVi ? "Đặt lại số liệu" : "Reset stats"}
              onClick={() => {
                clearStats();
                toast({
                  title: isVi
                    ? "Đã đặt lại thống kê nghe nhạc."
                    : "Listening stats reset.",
                  tone: "neutral",
                });
              }}
              className="mussy-focus-ring inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-colors hover:text-[var(--status-negative)]"
            >
              <RotateCcw size={13.5} />
            </button>
          ) : null}
        </div>
      </header>

      {/* Key Summary Strip */}
      <section className="grid grid-cols-1 gap-3.5 @[560px]:grid-cols-2 @[820px]:grid-cols-3">
        {/* Time Listened */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 @[560px]:col-span-2 @[820px]:col-span-1">
          <span className="text-[12px] font-medium text-[var(--text-muted)]">
            {isVi ? "Tổng thời gian nghe" : "Time listened"}
          </span>
          <div className="my-2">
            <p className="text-[32px] font-bold leading-tight tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatDurationCompact(summary.totalSeconds, isVi)}
            </p>
          </div>
          <p className="text-[12.5px] text-[var(--text-secondary)] tabular-nums">
            {isVi
              ? `${summary.activeDays} ngày hoạt động · Cao điểm ${summary.peakHour}:00`
              : `${summary.activeDays} active days · Peak ${summary.peakHour}:00`}
          </p>
        </div>

        {/* Top Track Spotlight (Click to Play) */}
        <button
          type="button"
          onClick={() => top1 && handlePlayTopTrack(top1)}
          disabled={!top1}
          className="group flex cursor-pointer items-center gap-3.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:bg-[var(--bg-raised)] disabled:cursor-default"
        >
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] bg-[var(--bg-raised)]">
            {top1Cover ? (
              <img
                src={top1Cover}
                alt={top1?.title ?? "Top 1"}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                <Disc3 size={22} />
              </div>
            )}
            <div
              className={cn(
                "absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity",
                top1Playing ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              )}
            >
              {top1Playing ? (
                <span
                  className="mussy-eq inline-flex h-4 items-end gap-[2px]"
                  data-playing="true"
                >
                  <span className="mussy-eq-bar" />
                  <span className="mussy-eq-bar" />
                  <span className="mussy-eq-bar" />
                  <span className="mussy-eq-bar" />
                </span>
              ) : (
                <Play size={18} className="fill-white text-white" />
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-[11.5px] font-medium text-[var(--accent)]">
              {isVi ? "Nghe nhiều nhất (#1)" : "Top track (#1)"}
            </span>
            <p className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
              {top1?.title ?? "—"}
            </p>
            <p className="truncate text-[12.5px] text-[var(--text-muted)] tabular-nums">
              {top1
                ? `${top1.artistName} · ${top1.plays} ${isVi ? "lượt" : "plays"} · ${Math.max(1, Math.round(top1.seconds / 60))}${isVi ? "p" : "m"}`
                : isVi
                  ? "Chưa có dữ liệu"
                  : "No track data"}
            </p>
          </div>
        </button>

        {/* Top Artist Spotlight */}
        {topArtist ? (
          topArtistMeta ? (
            <Link
              href={`/artist/${encodeURIComponent(topArtistMeta.browseId || topArtist.artistName)}`}
              className="group flex items-center gap-3.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:bg-[var(--bg-raised)]"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                {topArtistAvatar ? (
                  <img
                    src={topArtistAvatar}
                    alt={topArtist.artistName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                    <Disc3 size={22} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="block text-[11.5px] font-medium text-[var(--text-muted)]">
                  {isVi ? "Nghệ sĩ #1" : "Top artist"}
                </span>
                <p className="truncate text-[15px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                  {topArtist.artistName}
                </p>
                <p className="truncate text-[12.5px] text-[var(--text-secondary)] tabular-nums">
                  {formatDurationCompact(topArtist.seconds, isVi)} ·{" "}
                  {topArtist.sharePct}%
                </p>
              </div>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => handlePlayArtistTopTrack(topArtist.artistName)}
              className="group flex cursor-pointer items-center gap-3.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:bg-[var(--bg-raised)]"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                {topArtistAvatar ? (
                  <img
                    src={topArtistAvatar}
                    alt={topArtist.artistName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                    <Disc3 size={22} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="block text-[11.5px] font-medium text-[var(--text-muted)]">
                  {isVi ? "Nghệ sĩ #1" : "Top artist"}
                </span>
                <p className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                  {topArtist.artistName}
                </p>
                <p className="truncate text-[12.5px] text-[var(--text-secondary)] tabular-nums">
                  {formatDurationCompact(topArtist.seconds, isVi)} ·{" "}
                  {topArtist.sharePct}%
                </p>
              </div>
            </button>
          )
        ) : null}
      </section>

      {/* Top Tracks Ranked List (Spotify Style) */}
      <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            {isVi ? "Bài hát nghe nhiều nhất" : "Top tracks"}
          </h2>

          {summary.topTracks.length > 5 ? (
            <button
              type="button"
              onClick={() => setShowAllTracks((v) => !v)}
              className="cursor-pointer text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              {showAllTracks
                ? isVi
                  ? "Thu gọn Top 5"
                  : "Show top 5"
                : isVi
                  ? `Xem cả Top ${summary.topTracks.length}`
                  : `Show all ${summary.topTracks.length}`}
            </button>
          ) : null}
        </div>

        {visibleTracks.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
            {isVi ? "Chưa có dữ liệu bài hát." : "No listening data yet."}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]/60">
            {/* Table Column Header */}
            <div className="hidden grid-cols-[32px_minmax(0,1fr)_140px_116px] items-center gap-3 pb-2 text-[11.5px] font-medium text-[var(--text-muted)] sm:grid">
              <span className="text-center">#</span>
              <span>{isVi ? "Bài hát" : "Track"}</span>
              <span>{isVi ? "Tỉ trọng" : "Share"}</span>
              <span className="text-right">
                {isVi ? "Lượt · Thời lượng" : "Plays · Time"}
              </span>
            </div>

            {visibleTracks.map((tr, idx) => {
              const cover = upgradeArtworkUrl(tr.coverUrl);
              const isPlaying =
                currentTrack?.id === tr.trackId &&
                (status === "playing" || status === "loading");
              const barPct = Math.max(
                6,
                Math.round((tr.seconds / maxTrackSec) * 100),
              );
              const mins = Math.max(1, Math.round(tr.seconds / 60));

              return (
                <button
                  key={`${tr.trackId}-${idx}`}
                  type="button"
                  onClick={() => handlePlayTopTrack(tr)}
                  className="group grid w-full cursor-pointer grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-[8px] px-1 py-2.5 text-left transition-colors hover:bg-[var(--bg-raised)]/70 sm:grid-cols-[32px_minmax(0,1fr)_140px_116px]"
                >
                  {/* Rank / Hover Play */}
                  <div className="flex items-center justify-center">
                    {isPlaying ? (
                      <span
                        className="mussy-eq inline-flex h-3.5 items-end gap-[2px]"
                        data-playing="true"
                      >
                        <span className="mussy-eq-bar" />
                        <span className="mussy-eq-bar" />
                        <span className="mussy-eq-bar" />
                        <span className="mussy-eq-bar" />
                      </span>
                    ) : (
                      <>
                        <span
                          className={cn(
                            "text-[13px] font-semibold tabular-nums group-hover:hidden",
                            idx === 0
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)]",
                          )}
                        >
                          {idx + 1}
                        </span>
                        <Play
                          size={13}
                          className="hidden fill-current text-[var(--text-primary)] group-hover:block"
                        />
                      </>
                    )}
                  </div>

                  {/* Artwork + Title/Artist */}
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[6px] bg-[var(--bg-raised)]">
                      {cover ? (
                        <img
                          src={cover}
                          alt={tr.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                          <Disc3 size={16} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate text-[13.5px] font-medium",
                          isPlaying
                            ? "text-[var(--accent)]"
                            : "text-[var(--text-primary)]",
                        )}
                      >
                        {tr.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {tr.artistName}
                      </p>
                    </div>
                  </div>

                  {/* Proportional Bar */}
                  <div className="hidden items-center sm:flex">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--text-primary)]/10">
                      <div style={{ width: `${barPct}%` }} className="h-full">
                        <span
                          className={cn(
                            "animate-recap-bar-sweep block h-full w-full rounded-full",
                            idx === 0
                              ? "bg-[var(--accent)]"
                              : "bg-[var(--text-primary)]/40",
                          )}
                          style={{ "--recap-i": idx } as CSSProperties}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Plays + Minutes */}
                  <span className="text-right text-[12.5px] font-medium text-[var(--text-secondary)] tabular-nums">
                    {tr.plays} {isVi ? "lượt" : "plays"} · {mins}
                    {isVi ? "p" : "m"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Top Artists Grid (Spotify Circular Artist Row) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            {isVi ? "Nghệ sĩ nghe nhiều nhất" : "Top artists"}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 @[520px]:grid-cols-3 @[820px]:grid-cols-5">
          {summary.topArtists.slice(0, 5).map((art, idx) => {
            const matchedArtist = artistLookup.get(
              art.artistName.trim().toLowerCase(),
            );
            const avatar =
              matchedArtist?.avatarUrl ?? upgradeArtworkUrl(art.coverUrl);
            const cardInner = (
              <>
                <span
                  className={cn(
                    "self-start text-[11px] font-semibold tabular-nums",
                    idx === 0
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)]",
                  )}
                >
                  #{idx + 1}
                </span>
                <div className="my-2 h-20 w-20 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={art.artistName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                      <Disc3 size={24} />
                    </div>
                  )}
                </div>
                <p className="w-full truncate text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                  {art.artistName}
                </p>
                <p className="mt-0.5 w-full truncate text-[12px] text-[var(--text-muted)] tabular-nums">
                  {Math.max(1, Math.round(art.seconds / 60))}
                  {isVi ? " phút" : " mins"} · {art.sharePct}%
                </p>
                <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--text-primary)]/10">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      idx === 0
                        ? "bg-[var(--accent)]"
                        : "bg-[var(--text-primary)]/35",
                    )}
                    style={{ width: `${Math.max(8, art.sharePct)}%` }}
                  />
                </div>
              </>
            );

            return matchedArtist ? (
              <Link
                key={`${art.artistName}-${idx}`}
                href={`/artist/${encodeURIComponent(matchedArtist.browseId || art.artistName)}`}
                className="group mussy-focus-ring flex flex-col items-center rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-center transition-colors hover:bg-[var(--bg-raised)]"
              >
                {cardInner}
              </Link>
            ) : (
              <button
                key={`${art.artistName}-${idx}`}
                type="button"
                onClick={() => handlePlayArtistTopTrack(art.artistName)}
                className="group mussy-focus-ring flex cursor-pointer flex-col items-center rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-center transition-colors hover:bg-[var(--bg-raised)]"
              >
                {cardInner}
              </button>
            );
          })}
        </div>
      </section>

      {/* Time Distribution & Details Table */}
      <ListeningStatsCharts summary={summary} isVi={isVi} />
    </div>
  );
}
