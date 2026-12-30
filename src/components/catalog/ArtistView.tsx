"use client";

import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  Clapperboard,
  Disc3,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  Shuffle,
  SlidersHorizontal,
  User,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { TrackRow } from "@/components/catalog/TrackRow";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import {
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from "@/components/player/YouTubeEmbedDeck";
import { Button } from "@/components/ui/Button";
import { ArtistProfileSkeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import type { ArtistProfile } from "@/lib/audio/artist-catalog";
import {
  DEFAULT_ARTIST_TRACK_FILTER_STATE,
  countActiveArtistFilters,
  extractAvailableYears,
  filterAndSortArtistTracks,
  getTrackPlayCount,
  isCollaborationTrack,
  type ArtistDurationBucket,
  type ArtistTrackFilterState,
  type ArtistTrackSortBy,
} from "@/lib/catalog/artist-track-filters";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { buildAlbumHref } from "@/lib/utils/album-route";
import { formatCollabText } from "@/lib/utils/artist-credits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

const INITIAL_VISIBLE_TRACKS = 30;
const LOAD_MORE_STEP = 20;

const ARTIST_SORT_OPTIONS: ReadonlyArray<{
  id: ArtistTrackSortBy;
  vi: string;
  en: string;
  shortVi: string;
  shortEn: string;
}> = [
  {
    id: "popular",
    vi: "Phổ biến nhất",
    en: "Most popular",
    shortVi: "Phổ biến",
    shortEn: "Popular",
  },
  {
    id: "views_desc",
    vi: "Lượt xem cao → thấp",
    en: "Views: High → Low",
    shortVi: "Lượt xem ↓",
    shortEn: "Views ↓",
  },
  {
    id: "views_asc",
    vi: "Lượt xem thấp → cao",
    en: "Views: Low → High",
    shortVi: "Lượt xem ↑",
    shortEn: "Views ↑",
  },
  {
    id: "release_desc",
    vi: "Ngày phát hành mới nhất",
    en: "Release date: Newest",
    shortVi: "Mới nhất",
    shortEn: "Newest",
  },
  {
    id: "release_asc",
    vi: "Ngày phát hành cũ nhất",
    en: "Release date: Oldest",
    shortVi: "Cũ nhất",
    shortEn: "Oldest",
  },
  {
    id: "duration_desc",
    vi: "Thời lượng dài → ngắn",
    en: "Duration: Longest",
    shortVi: "Dài nhất",
    shortEn: "Longest",
  },
  {
    id: "duration_asc",
    vi: "Thời lượng ngắn → dài",
    en: "Duration: Shortest",
    shortVi: "Ngắn nhất",
    shortEn: "Shortest",
  },
  {
    id: "title_asc",
    vi: "Tên A → Z",
    en: "Title A → Z",
    shortVi: "A → Z",
    shortEn: "A → Z",
  },
];

const DURATION_BUCKET_OPTIONS: ReadonlyArray<{
  id: ArtistDurationBucket;
  vi: string;
  en: string;
}> = [
  { id: "all", vi: "Tất cả", en: "All" },
  { id: "short", vi: "< 3p", en: "< 3m" },
  { id: "medium", vi: "3–5p", en: "3–5m" },
  { id: "long", vi: "> 5p", en: "> 5m" },
];

export interface ArtistViewProps {
  artistId: string;
}

/**
 * Muted looping artist hero backdrop.
 * On Tauri desktop, resolves a direct 720p/1080p H.264 MP4 stream via Rust
 * so a native hardware-accelerated <video> plays with zero cross-origin focus
 * steal (never pausing the playing music) and crisp 1:1 pixels.
 * Falls back to `youtube-nocookie.com` iframe on web or if direct stream fails.
 */
function ArtistHeroVideoBackdrop({
  videoIds,
  onStatusChange,
}: {
  videoIds: string[];
  onStatusChange?: (status: "loading" | "ready" | "error") => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [mode, setMode] = useState<"native" | "iframe">(() =>
    isTauriRuntime() ? "native" : "iframe",
  );
  const [streamUrl, setStreamUrl] = useState<string | null>(null);

  const activeVideoId = videoIds[candidateIdx] ?? null;

  useEffect(() => {
    setCandidateIdx(0);
    setVisible(false);
    setStreamUrl(null);
    setMode(isTauriRuntime() ? "native" : "iframe");
  }, [videoIds.join(",")]);

  // Primary path: resolve direct HD H.264 MP4 stream on Tauri desktop
  useEffect(() => {
    if (mode !== "native" || !activeVideoId) return;
    let active = true;
    setVisible(false);
    setStreamUrl(null);
    onStatusChange?.("loading");

    void invoke<string | null>("ytm_get_hero_video_stream", {
      videoId: activeVideoId,
    })
      .then((url) => {
        if (!active) return;
        if (url) {
          setStreamUrl(url);
        } else if (candidateIdx + 1 < videoIds.length) {
          setCandidateIdx((prev) => prev + 1);
        } else {
          setCandidateIdx(0);
          setMode("iframe");
        }
      })
      .catch(() => {
        if (!active) return;
        setCandidateIdx(0);
        setMode("iframe");
      });

    return () => {
      active = false;
    };
  }, [mode, activeVideoId, candidateIdx, videoIds.length]);

  // Fallback path: youtube-nocookie.com iframe (isolated origin, never pauses active music)
  useEffect(() => {
    if (mode !== "iframe" || !activeVideoId) return;
    let active = true;
    let player: YTPlayerInstance | null = null;
    let revealTimer: number | null = null;
    setVisible(false);
    onStatusChange?.("loading");

    const mount = async () => {
      try {
        const YT = await loadYouTubeIframeApi();
        if (!active || !hostRef.current) return;

        const targetEl = document.createElement("div");
        targetEl.className = "h-full w-full";
        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(targetEl);

        player = new YT.Player(targetEl, {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          videoId: activeVideoId,
          playerVars: {
            mute: 1,
            autoplay: 1,
            playsinline: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            autohide: 1,
            start: 18,
          },
          events: {
            onReady: (e) => {
              if (!active) return;
              try {
                e.target.mute();
                e.target.setVolume(0);
                e.target.playVideo();
              } catch {
                // Ignore autoplay block
              }
            },
            onError: () => {
              if (!active) return;
              if (candidateIdx + 1 < videoIds.length) {
                setCandidateIdx((prev) => prev + 1);
              } else {
                onStatusChange?.("error");
              }
            },
            onStateChange: (e) => {
              if (!active) return;
              const PLAYING = YT.PlayerState?.PLAYING ?? 1;
              const ENDED = YT.PlayerState?.ENDED ?? 0;
              if (e.data === PLAYING) {
                if (revealTimer !== null) window.clearTimeout(revealTimer);
                revealTimer = window.setTimeout(() => {
                  if (active) {
                    setVisible(true);
                    onStatusChange?.("ready");
                  }
                }, 2400);
              } else if (e.data === ENDED) {
                setVisible(false);
                try {
                  e.target.seekTo(18, true);
                  e.target.playVideo();
                } catch {
                  // Ignore loop error
                }
              } else {
                if (revealTimer !== null) window.clearTimeout(revealTimer);
                setVisible(false);
              }
            },
          },
        });
      } catch {
        if (active) {
          onStatusChange?.("error");
        }
      }
    };

    void mount();

    return () => {
      active = false;
      if (revealTimer !== null) window.clearTimeout(revealTimer);
      try {
        player?.destroy();
      } catch {
        // Ignore cleanup error
      }
    };
  }, [mode, activeVideoId, candidateIdx, videoIds.length]);

  if (mode === "native") {
    if (!streamUrl) {
      return null;
    }
    return (
      <video
        ref={videoRef}
        key={streamUrl}
        src={streamUrl}
        muted
        autoPlay
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 30) {
            el.currentTime = Math.min(18, Math.floor(el.duration * 0.12));
          }
          void el.play().catch(() => {});
        }}
        onPlaying={() => {
          setVisible(true);
          onStatusChange?.("ready");
        }}
        onError={() => {
          if (candidateIdx + 1 < videoIds.length) {
            setCandidateIdx((prev) => prev + 1);
          } else {
            setCandidateIdx(0);
            setMode("iframe");
          }
        }}
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ease-out",
          visible ? "opacity-100" : "opacity-0",
        )}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      ref={hostRef}
      style={{
        width: "max(116%, 1280px)",
        aspectRatio: "16 / 9",
      }}
      className={cn(
        "pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden transition-opacity duration-700 ease-out [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0",
        visible ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

export function ArtistView({ artistId }: ArtistViewProps) {
  const router = useRouter();
  const { language, t } = useTranslation();
  const isVi = language === "vi";

  const [profile, setProfile] = useState<ArtistProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [failedHeroUrl, setFailedHeroUrl] = useState<string | null>(null);
  const [loadedHeroUrl, setLoadedHeroUrl] = useState<string | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const a = profile?.artist;
    if (loading || !a) return;
    const candidate =
      upgradeArtworkUrl(a.bannerUrl, { mode: "banner" }) ??
      upgradeArtworkUrl(a.avatarUrl, { mode: "avatar" });
    if (
      candidate &&
      heroImgRef.current?.complete &&
      heroImgRef.current.naturalWidth > 0
    ) {
      setLoadedHeroUrl(candidate);
    }
  }, [loading, profile]);
  const [heroMode, setHeroMode] = useState<"image" | "video">("image");
  const [heroVideoStatus, setHeroVideoStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_TRACKS);
  const [filterState, setFilterState] = useState<ArtistTrackFilterState>(() => ({
    ...DEFAULT_ARTIST_TRACK_FILTER_STATE,
  }));
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedAll, setSavedAll] = useState(false);
  const [tapSeq, setTapSeq] = useState<Record<string, number>>({});

  const pulseButton = (key: string) => {
    setTapSeq((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  };

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sortPopoverRef = useRef<HTMLDivElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const addImportedTracks = useUserLibraryStore((s) => s.addImportedTracks);
  const toggleFollowArtist = useUserLibraryStore((s) => s.toggleFollowArtist);
  const isFollowingArtist = useUserLibraryStore((s) => s.isFollowingArtist);
  const { toast } = useToast();

  const updateFilterState = (patch: Partial<ArtistTrackFilterState>) => {
    setFilterState((prev) => ({ ...prev, ...patch }));
    setVisibleCount(INITIAL_VISIBLE_TRACKS);
  };

  const resetAllFilters = () => {
    setFilterState({ ...DEFAULT_ARTIST_TRACK_FILTER_STATE });
    setSearchOpen(false);
    setSortOpen(false);
    setFilterOpen(false);
    setVisibleCount(INITIAL_VISIBLE_TRACKS);
  };

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    setFilterState({ ...DEFAULT_ARTIST_TRACK_FILTER_STATE });
    setSortOpen(false);
    setFilterOpen(false);
    setSearchOpen(false);
    setVisibleCount(INITIAL_VISIBLE_TRACKS);
  }, [artistId]);

  useEffect(() => {
    if (!sortOpen && !filterOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        sortOpen &&
        sortPopoverRef.current &&
        target &&
        !sortPopoverRef.current.contains(target)
      ) {
        setSortOpen(false);
      }
      if (
        filterOpen &&
        filterPopoverRef.current &&
        target &&
        !filterPopoverRef.current.contains(target)
      ) {
        setFilterOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setSortOpen(false);
        setFilterOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [sortOpen, filterOpen]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/artists/${encodeURIComponent(artistId)}`);
        const json = (await res.json().catch(() => null)) as {
          data?: ArtistProfile | null;
          error?: { message?: string } | null;
        } | null;

        if (!active) return;
        if (!res.ok || !json?.data) {
          setErrorMsg(json?.error?.message || t.artistLoadErrorFallback);
          return;
        }

        setProfile(json.data);
        setHeroMode("image");
        setFailedHeroUrl(null);
        setLoadedHeroUrl(null);
        setVisibleCount(INITIAL_VISIBLE_TRACKS);
        setFilterState({ ...DEFAULT_ARTIST_TRACK_FILTER_STATE });
        setSortOpen(false);
        setFilterOpen(false);
        setSearchOpen(false);
        setSavedAll(false);
      } catch {
        if (active) setErrorMsg(t.artistLoadNetworkError);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [artistId, reloadKey, t.artistLoadErrorFallback, t.artistLoadNetworkError]);

  const tracks = useMemo(() => profile?.tracks ?? [], [profile?.tracks]);
  const albums = useMemo(() => profile?.albums ?? [], [profile?.albums]);
  const singles = useMemo(() => profile?.singles ?? [], [profile?.singles]);
  const videos = useMemo(() => profile?.videos ?? [], [profile?.videos]);
  const relatedArtists = useMemo(
    () => profile?.relatedArtists ?? [],
    [profile?.relatedArtists],
  );
  const artist = profile?.artist ?? null;
  const isFollowing = artist ? isFollowingArtist(artist.id) : false;

  const likedIdSet = useMemo(
    () => new Set(likedTracks.map((item) => item.id)),
    [likedTracks],
  );

  const {
    soloTracks,
    collabTracks,
    availableYears,
    hasUnknownYear,
    hasPlayCountData,
    likedInArtistCount,
  } = useMemo(() => {
    const artistName = artist?.name ?? "";
    const solo: PlayerTrack[] = [];
    const collab: PlayerTrack[] = [];
    let unknownYear = false;
    let anyPlayCount = false;
    let likedCount = 0;
    for (const track of tracks) {
      if (isCollaborationTrack(track, artistName)) {
        collab.push(track);
      } else {
        solo.push(track);
      }
      if (!track.releaseYear && !track.releaseDate) {
        unknownYear = true;
      }
      if (getTrackPlayCount(track) !== null) {
        anyPlayCount = true;
      }
      if (likedIdSet.has(track.id)) {
        likedCount += 1;
      }
    }
    return {
      soloTracks: solo,
      collabTracks: collab,
      availableYears: extractAvailableYears(tracks),
      hasUnknownYear: unknownYear,
      hasPlayCountData: anyPlayCount,
      likedInArtistCount: likedCount,
    };
  }, [tracks, artist?.name, likedIdSet]);

  const filteredTracks = useMemo(
    () =>
      filterAndSortArtistTracks(
        tracks,
        artist?.name ?? "",
        filterState,
        likedIdSet,
      ),
    [tracks, artist?.name, filterState, likedIdSet],
  );

  const activeFilterCount = countActiveArtistFilters(filterState);
  const filterPopoverBadgeCount =
    (filterState.year !== "all" ? 1 : 0) +
    (filterState.durationBucket !== "all" ? 1 : 0) +
    (filterState.likedOnly ? 1 : 0);
  const hasAnyActiveCriteria =
    activeFilterCount > 0 ||
    filterState.category !== "all" ||
    filterState.query.trim().length > 0;
  const activeSortOption =
    ARTIST_SORT_OPTIONS.find((opt) => opt.id === filterState.sortBy) ??
    ARTIST_SORT_OPTIONS[0]!;

  const visibleTracks = filteredTracks.slice(0, visibleCount);
  const remainingTracks = Math.max(0, filteredTracks.length - visibleTracks.length);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const playbackList = hasAnyActiveCriteria ? filteredTracks : tracks;

  const isCurrentArtistPlaying = Boolean(
    currentTrackId &&
      playbackList.some((tr) => tr.id === currentTrackId) &&
      (status === "playing" || status === "loading" || status === "buffering"),
  );

  const handlePlayAll = (shuffleMode = false) => {
    const targetQueue = playbackList;
    if (targetQueue.length === 0) return;
    if (!shuffleMode && isCurrentArtistPlaying) {
      togglePlayPause();
      return;
    }
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    const startIdx = shuffleMode
      ? Math.floor(Math.random() * targetQueue.length)
      : 0;
    playTrack(targetQueue[startIdx]!, targetQueue, startIdx);
  };

  const handleSaveAll = () => {
    if (!artist || tracks.length === 0) return;
    addImportedTracks(tracks);
    setSavedAll(true);
    toast({
      title: isVi
        ? `Đã lưu toàn bộ ${tracks.length} bài hát của ${artist.name} vào thư viện!`
        : `Saved all ${tracks.length} tracks by ${artist.name} to library!`,
      tone: "positive",
    });
  };

  const handleToggleFollow = () => {
    if (!artist) return;
    const nowFollowing = toggleFollowArtist(artist.id);
    toast({
      title: isVi
        ? nowFollowing
          ? `Đã theo dõi ${artist.name}`
          : `Đã bỏ theo dõi ${artist.name}`
        : nowFollowing
          ? `Following ${artist.name}`
          : `Unfollowed ${artist.name}`,
      tone: "neutral",
    });
  };

  const handleShare = async () => {
    if (!artist || typeof window === "undefined") return;
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      toast({
        title: isVi
          ? `Đã sao chép liên kết trang ${artist.name}`
          : `Copied ${artist.name} profile link`,
        tone: "positive",
      });
    } catch {
      toast({
        title: isVi ? "Không thể sao chép liên kết" : "Could not copy link",
        tone: "negative",
      });
    }
  };

  if (loading) {
    return (
      <ArtistProfileSkeleton
        onBack={() => router.back()}
        backLabel={t.back}
      />
    );
  }

  if (errorMsg || !artist) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="mussy-focus-ring inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={15} />
          <span>{t.back}</span>
        </button>
        <StateCard
          icon={User}
          title={t.artistNotFound}
          description={errorMsg || t.artistNotFoundDesc}
          actionLabel={t.retry}
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  const safeBanner = upgradeArtworkUrl(artist.bannerUrl, { mode: "banner" });
  const safeAvatar = upgradeArtworkUrl(artist.avatarUrl, { mode: "avatar" });
  const heroImageUrl = safeBanner ?? safeAvatar;
  const showHeroImage = Boolean(heroImageUrl && failedHeroUrl !== heroImageUrl);
  const heroPhotoLoaded = Boolean(heroImageUrl && loadedHeroUrl === heroImageUrl);
  const heroVideoCandidates = Array.from(
    new Set(
      [
        artist.heroVideoId,
        ...videos.map((v) => v.externalVideoId),
      ].filter((id): id is string => Boolean(id)),
    ),
  );
  const hasHeroVideo = heroVideoCandidates.length > 0;
  const showHeroVideo = heroMode === "video" && hasHeroVideo;

  return (
    <div
      key={artist.id || artist.name}
      className="animate-content-reveal space-y-10 pb-8"
    >
      {/* Cinematic Artist Hero Card (Image or Muted Looping Video Backdrop) */}
      <section
        aria-label="Artist profile banner"
        className="relative flex h-[340px] flex-col justify-between overflow-hidden rounded-[22px] border border-[var(--border-hairline)] shadow-lg sm:h-[400px] lg:h-[440px]"
      >
        {/* Background Layer: Photo or Video */}
        <div className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden bg-[var(--bg-raised)]">
          {showHeroImage && heroImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={heroImgRef}
              src={heroImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedHeroUrl(heroImageUrl)}
              onError={() => setFailedHeroUrl(heroImageUrl)}
              data-loaded={heroPhotoLoaded ? "true" : "false"}
              className="mussy-hero-photo absolute inset-0 h-full w-full object-cover object-[50%_28%]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--bg-raised)] to-[var(--bg-canvas)]">
              <User size={72} className="text-[var(--text-muted)] opacity-35" />
            </div>
          )}

          {showHeroVideo && heroVideoCandidates.length > 0 ? (
            <ArtistHeroVideoBackdrop
              key={heroVideoCandidates[0]}
              videoIds={heroVideoCandidates}
              onStatusChange={(nextStatus) => {
                setHeroVideoStatus(nextStatus);
                if (nextStatus === "error") {
                  setHeroMode("image");
                  toast({
                    title: isVi
                      ? "Không tải được video bìa cho nghệ sĩ này"
                      : "Couldn't load cover video for this artist",
                    tone: "negative",
                  });
                }
              }}
            />
          ) : null}

          {/* Cinematic dark scrim (clean in both Light & Dark themes) */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom, rgba(0,0,0,0.32) 0%, rgba(0,0,0,0.10) 36%, rgba(0,0,0,0.68) 76%, rgba(0,0,0,0.88) 100%)",
            }}
          />
        </div>

        {/* Top Floating Controls: Back (Left) & Video/Image + Save + Share (Right) */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-4 sm:px-6 lg:px-8">
          <button
            type="button"
            aria-label={t.back}
            onClick={() => router.back()}
            className="mussy-focus-ring flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-md transition-[background-color,transform] duration-150 hover:bg-black/60 active:scale-90"
          >
            <ChevronLeft size={20} strokeWidth={2} />
          </button>

          <div className="flex items-center gap-2">
            {hasHeroVideo ? (
              <button
                type="button"
                aria-label={
                  showHeroVideo
                    ? isVi
                      ? "Chuyển bìa sang ảnh tĩnh"
                      : "Switch backdrop to photo"
                    : isVi
                      ? "Chuyển bìa sang video nền"
                      : "Switch backdrop to video"
                }
                title={
                  showHeroVideo
                    ? isVi
                      ? "Đổi sang ảnh bìa"
                      : "Switch to photo"
                    : isVi
                      ? "Đổi sang video nền"
                      : "Switch to video"
                }
                onClick={() => {
                  const next = heroMode === "video" ? "image" : "video";
                  setHeroMode(next);
                  setHeroVideoStatus(next === "video" ? "loading" : "idle");
                }}
                className={cn(
                  "mussy-focus-ring flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-90",
                  showHeroVideo
                    ? "border-[var(--accent)]/60 bg-[var(--accent)]/85 text-white"
                    : "border-white/15 bg-black/40 text-white hover:bg-black/60",
                )}
              >
                {showHeroVideo && heroVideoStatus === "loading" ? (
                  <Loader2 size={17} strokeWidth={2} className="animate-spin" />
                ) : showHeroVideo ? (
                  <ImageIcon size={17} strokeWidth={2} />
                ) : (
                  <Clapperboard size={17} strokeWidth={2} />
                )}
              </button>
            ) : null}

            {tracks.length > 0 ? (
              <button
                type="button"
                aria-label={
                  isVi
                    ? `Lưu tất cả ${tracks.length} bài vào thư viện`
                    : `Save all ${tracks.length} tracks to library`
                }
                title={
                  isVi
                    ? `Lưu tất cả (${tracks.length} bài) vào thư viện`
                    : `Save all (${tracks.length}) to library`
                }
                onClick={handleSaveAll}
                className={cn(
                  "mussy-focus-ring flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-90",
                  savedAll
                    ? "border-[var(--accent)]/60 bg-[var(--accent)]/85 text-white"
                    : "border-white/15 bg-black/40 text-white hover:bg-black/60",
                )}
              >
                {savedAll ? (
                  <BookmarkCheck size={17} strokeWidth={2} />
                ) : (
                  <BookmarkPlus size={17} strokeWidth={2} />
                )}
              </button>
            ) : null}

            <button
              type="button"
              aria-label={isVi ? "Chia sẻ nghệ sĩ" : "Share artist"}
              title={isVi ? "Chia sẻ" : "Share"}
              onClick={() => void handleShare()}
              className="mussy-focus-ring flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-md transition-[background-color,transform] duration-150 hover:bg-black/60 active:scale-90"
            >
              <Share2 size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Lower-Center Artist Identity & 3-Circle Action Cluster */}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-6 text-center">
          <div className="space-y-1">
            <h1
              style={{ "--reveal-delay": "70ms" } as CSSProperties}
              className="animate-hero-text text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] sm:text-5xl"
            >
              {artist.name}
            </h1>
            <p
              style={{ "--reveal-delay": "120ms" } as CSSProperties}
              className="animate-hero-text text-[13.5px] font-medium text-white/80"
            >
              {artist.subscriberCount
                ? /người đăng ký|subscriber/i.test(artist.subscriberCount)
                  ? artist.subscriberCount
                  : `${artist.subscriberCount} ${isVi ? "người đăng ký" : "subscribers"}`
                : `${tracks.length} ${t.fullTracksShort}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {/* Primary Mussy Accent Play Pill (matte, no glow, tactile click animation) */}
            <button
              type="button"
              style={{ "--reveal-delay": "155ms" } as CSSProperties}
              aria-label={isCurrentArtistPlaying ? (isVi ? "Tạm dừng" : "Pause") : t.play}
              disabled={playbackList.length === 0}
              onClick={() => {
                pulseButton("play");
                handlePlayAll(false);
              }}
              className="animate-hero-pill mussy-focus-ring relative inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-6 text-[13.5px] font-semibold text-white transition-[transform,filter] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:brightness-105 active:scale-[0.92] disabled:opacity-40"
            >
              {tapSeq.play ? (
                <span
                  key={`artist-play-ripple-${tapSeq.play}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--accent)]"
                />
              ) : null}
              {isCurrentArtistPlaying ? (
                <Pause
                  key={`artist-pause-${tapSeq.play ?? 0}`}
                  size={16}
                  fill="currentColor"
                  strokeWidth={0}
                  className="animate-icon-swap"
                />
              ) : (
                <Play
                  key={`artist-play-${tapSeq.play ?? 0}`}
                  size={16}
                  fill="currentColor"
                  strokeWidth={0}
                  className="animate-icon-swap ml-0.5"
                />
              )}
              <span>
                {isCurrentArtistPlaying
                  ? isVi
                    ? "Tạm dừng"
                    : "Pause"
                  : isVi
                    ? "Phát ngay"
                    : "Play"}
              </span>
            </button>

            {/* Secondary Glass Shuffle Pill */}
            <button
              type="button"
              style={{ "--reveal-delay": "200ms" } as CSSProperties}
              aria-label={t.shuffle}
              disabled={playbackList.length === 0}
              onClick={() => {
                pulseButton("shuffle");
                handlePlayAll(true);
              }}
              className="animate-hero-pill mussy-focus-ring relative inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/85 px-5 text-[13.5px] font-medium text-[var(--text-primary)] backdrop-blur-xl transition-[background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:bg-[var(--bg-raised)] active:scale-[0.92] disabled:opacity-40"
            >
              {tapSeq.shuffle ? (
                <span
                  key={`artist-shuf-ripple-${tapSeq.shuffle}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-[var(--text-muted)]/60"
                />
              ) : null}
              <Shuffle
                key={`artist-shuf-icon-${tapSeq.shuffle ?? 0}`}
                size={15}
                strokeWidth={2}
                className={tapSeq.shuffle ? "animate-btn-pop" : undefined}
              />
              <span>{t.shuffle}</span>
            </button>

            {/* Follow Pill */}
            <button
              type="button"
              style={{ "--reveal-delay": "245ms" } as CSSProperties}
              aria-label={isFollowing ? t.following : t.follow}
              aria-pressed={isFollowing}
              onClick={() => {
                pulseButton("follow");
                handleToggleFollow();
              }}
              className={cn(
                "animate-hero-pill mussy-focus-ring relative inline-flex h-11 items-center gap-2 rounded-full border px-5 text-[13.5px] font-medium backdrop-blur-xl transition-[background-color,color,border-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-[0.92]",
                isFollowing
                  ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)]/85 text-[var(--text-primary)] hover:bg-[var(--bg-raised)]",
              )}
            >
              {tapSeq.follow ? (
                <span
                  key={`artist-follow-ripple-${tapSeq.follow}`}
                  aria-hidden="true"
                  className={cn(
                    "animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border",
                    isFollowing ? "border-[var(--accent)]" : "border-[var(--text-muted)]/60",
                  )}
                />
              ) : null}
              {isFollowing ? (
                <UserCheck
                  key={`artist-following-${tapSeq.follow ?? 0}`}
                  size={15}
                  strokeWidth={2}
                  className="animate-btn-pop"
                />
              ) : (
                <UserPlus
                  key={`artist-follow-${tapSeq.follow ?? 0}`}
                  size={15}
                  strokeWidth={2}
                  className={tapSeq.follow ? "animate-icon-swap" : undefined}
                />
              )}
              <span>{isFollowing ? t.following : t.follow}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 1. Popular / All Songs Section */}
      <section aria-label="Artist tracks" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
              {isVi ? "Phổ biến" : "Popular"}
            </h2>
            {soloTracks.length > 0 && collabTracks.length > 0 ? (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "all" as const, label: isVi ? "Tất cả" : "All", count: tracks.length },
                    { id: "solo" as const, label: isVi ? "Nhạc lẻ" : "Solo", count: soloTracks.length },
                    { id: "collabs" as const, label: isVi ? "Hợp tác" : "Feat.", count: collabTracks.length },
                  ] as const
                ).map((pill) => {
                  const active = filterState.category === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateFilterState({ category: pill.id })}
                      className={cn(
                        "mussy-focus-ring inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                        active
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={cn(
                          "font-mono-time text-[10.5px]",
                          active ? "text-white/85" : "text-[var(--text-muted)]",
                        )}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {tracks.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {/* Sort Dropdown */}
              <div ref={sortPopoverRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={sortOpen}
                  aria-label={isVi ? "Sắp xếp bài hát" : "Sort tracks"}
                  onClick={() => {
                    setSortOpen((prev) => !prev);
                    setFilterOpen(false);
                  }}
                  className={cn(
                    "mussy-focus-ring inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                    filterState.sortBy !== "popular" || sortOpen
                      ? "border-[var(--accent)]/60 bg-[var(--accent)]/12 text-[var(--accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <ArrowUpDown size={13.5} strokeWidth={1.85} />
                  <span>
                    {filterState.sortBy === "popular"
                      ? isVi
                        ? "Sắp xếp"
                        : "Sort"
                      : isVi
                        ? activeSortOption.shortVi
                        : activeSortOption.shortEn}
                  </span>
                  <ChevronDown
                    size={13}
                    strokeWidth={2}
                    className={cn(
                      "transition-transform duration-150",
                      sortOpen && "rotate-180",
                    )}
                  />
                </button>

                {sortOpen ? (
                  <div
                    role="menu"
                    aria-label={isVi ? "Tùy chọn sắp xếp" : "Sort options"}
                    className="animate-popover-enter absolute right-0 top-11 z-40 w-60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 p-1.5 text-[var(--text-primary)] shadow-[0_20px_50px_-14px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
                  >
                    <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {isVi ? "Sắp xếp theo" : "Sort by"}
                    </p>
                    {ARTIST_SORT_OPTIONS.map((opt) => {
                      const selected = filterState.sortBy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          onClick={() => {
                            updateFilterState({ sortBy: opt.id });
                            setSortOpen(false);
                          }}
                          className={cn(
                            "mussy-focus-ring flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors",
                            selected
                              ? "bg-[var(--accent)]/14 text-[var(--accent)]"
                              : "text-[var(--text-primary)] hover:bg-[var(--bg-raised)]",
                          )}
                        >
                          <span>{isVi ? opt.vi : opt.en}</span>
                          {selected ? (
                            <Check size={14} strokeWidth={2.25} className="shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                    {!hasPlayCountData ? (
                      <p className="mt-1 border-t border-[var(--border-hairline)] px-2.5 pt-2 pb-1 text-[11px] leading-snug text-[var(--text-muted)]">
                        {isVi
                          ? "Chưa có dữ liệu lượt xem cho nghệ sĩ này."
                          : "View count data is unavailable for these tracks."}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Filter Popover */}
              <div ref={filterPopoverRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={filterOpen}
                  aria-label={isVi ? "Bộ lọc bài hát" : "Filter tracks"}
                  onClick={() => {
                    setFilterOpen((prev) => !prev);
                    setSortOpen(false);
                  }}
                  className={cn(
                    "mussy-focus-ring inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                    filterPopoverBadgeCount > 0 || filterOpen
                      ? "border-[var(--accent)]/60 bg-[var(--accent)]/12 text-[var(--accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <SlidersHorizontal size={13.5} strokeWidth={1.85} />
                  <span>{isVi ? "Bộ lọc" : "Filters"}</span>
                  {filterPopoverBadgeCount > 0 ? (
                    <span
                      data-testid="artist-filter-badge"
                      className="font-mono-time inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10.5px] font-bold text-white"
                    >
                      {filterPopoverBadgeCount}
                    </span>
                  ) : null}
                </button>

                {filterOpen ? (
                  <div
                    role="dialog"
                    aria-label={isVi ? "Bộ lọc bài hát" : "Track filters"}
                    className="animate-popover-enter absolute right-0 top-11 z-40 w-80 max-w-[calc(100vw-2rem)] space-y-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.58)] backdrop-blur-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                      <span className="text-[13px] font-semibold">
                        {isVi ? "Bộ lọc nâng cao" : "Filter tracks"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateFilterState({
                            year: "all",
                            durationBucket: "all",
                            likedOnly: false,
                          })
                        }
                        disabled={filterPopoverBadgeCount === 0}
                        className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40"
                      >
                        <RotateCcw size={11.5} />
                        <span>{isVi ? "Đặt lại" : "Reset"}</span>
                      </button>
                    </div>

                    {/* Release Year */}
                    <div className="space-y-1.5">
                      <p className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                        {isVi ? "Năm phát hành" : "Release year"}
                      </p>
                      <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-0.5">
                        <button
                          type="button"
                          aria-pressed={filterState.year === "all"}
                          onClick={() => updateFilterState({ year: "all" })}
                          className={cn(
                            "mussy-focus-ring cursor-pointer rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                            filterState.year === "all"
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          {isVi ? "Tất cả" : "All"}
                        </button>
                        {availableYears.map((yr) => {
                          const active = filterState.year === yr;
                          return (
                            <button
                              key={yr}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateFilterState({ year: yr })}
                              className={cn(
                                "mussy-focus-ring font-mono-time cursor-pointer rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                                active
                                  ? "bg-[var(--accent)] text-white"
                                  : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                              )}
                            >
                              {yr}
                            </button>
                          );
                        })}
                        {hasUnknownYear ? (
                          <button
                            type="button"
                            aria-pressed={filterState.year === "unknown"}
                            onClick={() => updateFilterState({ year: "unknown" })}
                            className={cn(
                              "mussy-focus-ring cursor-pointer rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                              filterState.year === "unknown"
                                ? "bg-[var(--accent)] text-white"
                                : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                            )}
                          >
                            {isVi ? "Chưa rõ năm" : "Unknown year"}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Duration */}
                    <div className="space-y-1.5">
                      <p className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                        {isVi ? "Thời lượng" : "Duration"}
                      </p>
                      <div className="grid grid-cols-4 gap-1">
                        {DURATION_BUCKET_OPTIONS.map((opt) => {
                          const active = filterState.durationBucket === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                updateFilterState({ durationBucket: opt.id })
                              }
                              className={cn(
                                "mussy-focus-ring cursor-pointer rounded-lg py-1.5 text-[11.5px] font-medium transition-colors",
                                active
                                  ? "bg-[var(--accent)] text-white"
                                  : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                              )}
                            >
                              {isVi ? opt.vi : opt.en}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Liked only */}
                    <div className="border-t border-[var(--border-hairline)] pt-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={filterState.likedOnly}
                        onClick={() =>
                          updateFilterState({ likedOnly: !filterState.likedOnly })
                        }
                        className={cn(
                          "mussy-focus-ring flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors",
                          filterState.likedOnly
                            ? "border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        <span className="flex items-center gap-2 text-[12px] font-medium">
                          <Heart
                            size={14}
                            className={
                              filterState.likedOnly
                                ? "text-[var(--accent)]"
                                : "text-[var(--text-muted)]"
                            }
                            fill={filterState.likedOnly ? "currentColor" : "none"}
                          />
                          <span>
                            {isVi ? "Chỉ bài đã thích" : "Liked songs only"}
                          </span>
                        </span>
                        <span className="font-mono-time text-[11.5px] text-[var(--text-muted)]">
                          {likedInArtistCount}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {searchOpen ? (
                <div className="animate-page-enter relative flex items-center">
                  <Search
                    size={15}
                    strokeWidth={1.75}
                    className="pointer-events-none absolute left-3 text-[var(--text-muted)]"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    aria-label={
                      isVi
                        ? `Tìm bài hát của ${artist.name}`
                        : `Search ${artist.name} tracks`
                    }
                    value={filterState.query}
                    onChange={(e) => updateFilterState({ query: e.target.value })}
                    placeholder={
                      isVi
                        ? `Tìm bài của ${artist.name}...`
                        : `Filter ${artist.name} tracks...`
                    }
                    className="mussy-focus-ring h-9 w-56 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-8 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:w-64"
                  />
                  <button
                    type="button"
                    aria-label={isVi ? "Đóng tìm kiếm" : "Close search"}
                    onClick={() => {
                      updateFilterState({ query: "" });
                      setSearchOpen(false);
                    }}
                    className="mussy-focus-ring absolute right-2 flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                  >
                    <X size={13} strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={
                    isVi
                      ? `Tìm bài hát của ${artist.name}`
                      : `Search ${artist.name} tracks`
                  }
                  onClick={() => setSearchOpen(true)}
                  className="gap-1.5 rounded-full"
                >
                  <Search size={14} strokeWidth={1.75} />
                  <span>{isVi ? "Tìm trong nghệ sĩ" : "Search artist"}</span>
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {/* Active Filter / Sort Summary Chips */}
        {tracks.length > 0 && hasAnyActiveCriteria ? (
          <div
            data-testid="artist-active-filters"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)]/80 bg-[var(--bg-card)]/60 px-3 py-2 text-[12px]"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-testid="artist-filtered-count"
                className="font-mono-time mr-1 text-[11.5px] font-medium text-[var(--text-secondary)]"
              >
                {isVi
                  ? `Hiển thị ${filteredTracks.length} / ${tracks.length} bài`
                  : `Showing ${filteredTracks.length} / ${tracks.length} tracks`}
              </span>

              {filterState.sortBy !== "popular" ? (
                <button
                  type="button"
                  onClick={() => updateFilterState({ sortBy: "popular" })}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent)]/14 px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--accent)] hover:bg-[var(--accent)]/22"
                >
                  <span>
                    {isVi ? activeSortOption.vi : activeSortOption.en}
                  </span>
                  <X size={11} />
                </button>
              ) : null}

              {filterState.category !== "all" ? (
                <button
                  type="button"
                  onClick={() => updateFilterState({ category: "all" })}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80"
                >
                  <span>
                    {filterState.category === "solo"
                      ? isVi
                        ? "Nhạc lẻ"
                        : "Solo"
                      : isVi
                        ? "Hợp tác"
                        : "Feat."}
                  </span>
                  <X size={11} />
                </button>
              ) : null}

              {filterState.year !== "all" ? (
                <button
                  type="button"
                  onClick={() => updateFilterState({ year: "all" })}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80"
                >
                  <span>
                    {filterState.year === "unknown"
                      ? isVi
                        ? "Chưa rõ năm"
                        : "Unknown year"
                      : isVi
                        ? `Năm ${filterState.year}`
                        : `Year ${filterState.year}`}
                  </span>
                  <X size={11} />
                </button>
              ) : null}

              {filterState.durationBucket !== "all" ? (
                <button
                  type="button"
                  onClick={() => updateFilterState({ durationBucket: "all" })}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80"
                >
                  <span>
                    {(() => {
                      const opt = DURATION_BUCKET_OPTIONS.find(
                        (d) => d.id === filterState.durationBucket,
                      );
                      return opt ? (isVi ? opt.vi : opt.en) : filterState.durationBucket;
                    })()}
                  </span>
                  <X size={11} />
                </button>
              ) : null}

              {filterState.likedOnly ? (
                <button
                  type="button"
                  onClick={() => updateFilterState({ likedOnly: false })}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80"
                >
                  <Heart size={10.5} className="text-[var(--accent)]" fill="currentColor" />
                  <span>{isVi ? "Đã thích" : "Liked"}</span>
                  <X size={11} />
                </button>
              ) : null}

              {filterState.query.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    updateFilterState({ query: "" });
                    setSearchOpen(false);
                  }}
                  className="mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80"
                >
                  <span>&ldquo;{filterState.query.trim()}&rdquo;</span>
                  <X size={11} />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={resetAllFilters}
              className="mussy-focus-ring inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw size={11.5} />
              <span>{isVi ? "Đặt lại" : "Reset"}</span>
            </button>
          </div>
        ) : null}

        {tracks.length === 0 ? (
          <StateCard
            icon={Disc3}
            title={t.noSongsYet}
            description={t.noSongsDesc}
          />
        ) : filteredTracks.length === 0 ? (
          <StateCard
            icon={Search}
            title={
              filterState.query.trim()
                ? isVi
                  ? `Không tìm thấy bài hát khớp "${filterState.query.trim()}"`
                  : `No tracks matching "${filterState.query.trim()}"`
                : isVi
                  ? "Không có bài hát nào khớp bộ lọc"
                  : "No tracks match the active filters"
            }
            description={
              isVi
                ? "Thử thay đổi điều kiện lọc hoặc đặt lại để xem toàn bộ bài hát."
                : "Adjust your filters or reset them to view all tracks."
            }
            actionLabel={isVi ? "Đặt lại bộ lọc" : "Reset filters"}
            onAction={resetAllFilters}
          />
        ) : (
          <div className="space-y-3">
            <div className="divide-y divide-[var(--border-hairline)]/60">
              {visibleTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  queue={filteredTracks}
                  index={idx}
                  showSourceBadge={false}
                  showPlayCount
                />
              ))}
            </div>

            {remainingTracks > 0 ? (
              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
                  className="gap-2 rounded-full px-5"
                >
                  <ChevronDown size={16} strokeWidth={1.75} />
                  <span>
                    {isVi
                      ? `Xem thêm (${remainingTracks})`
                      : `Show more (${remainingTracks})`}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* 2 & 3. Singles & EPs + Albums Horizontal Shelves (open dedicated /album page) */}
      {(
        [
          {
            items: singles,
            ariaLabel: "Singles and EPs",
            heading: isVi ? "Đĩa đơn" : "Singles & EPs",
            fallbackType: isVi ? "Đĩa đơn" : "Single",
          },
          {
            items: albums,
            ariaLabel: "Albums",
            heading: "Albums",
            fallbackType: "Album",
          },
        ] as const
      ).map((shelf) =>
        shelf.items.length > 0 ? (
          <section key={shelf.ariaLabel} aria-label={shelf.ariaLabel} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                {shelf.heading}
              </h2>
              <span className="font-mono-time text-[12.5px] text-[var(--text-muted)]">
                {shelf.items.length}
              </span>
            </div>
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {shelf.items.map((release) => (
                <Link
                  key={release.id}
                  href={buildAlbumHref({
                    id: release.id,
                    browseId: release.browseId,
                    playlistId: release.playlistId,
                    title: release.title,
                    artistName: artist.name,
                    artistId: artist.browseId ?? artist.id,
                    coverUrl: release.coverUrl,
                    year: release.year,
                    type: release.type,
                  })}
                  className="mussy-focus-ring group flex w-[152px] shrink-0 flex-col gap-2 rounded-[14px] text-left sm:w-[172px]"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-md">
                    {release.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={
                          upgradeArtworkUrl(release.coverUrl, { mode: "thumb" }) ??
                          release.coverUrl
                        }
                        alt={release.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onLoad={handleArtworkImgLoad}
                        onError={handleArtworkImgError}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Disc3 size={32} className="text-[var(--text-muted)]" />
                      </div>
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-white opacity-0 shadow-lg transition-[transform,opacity] duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                    >
                      <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />
                    </span>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {release.title}
                    </p>
                    <p className="truncate text-[12px] text-[var(--text-muted)]">
                      {release.year
                        ? `${shelf.fallbackType} · ${release.year}`
                        : release.subtitle ?? shelf.fallbackType}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null,
      )}

      {/* 4. Videos 16:9 Horizontal Shelf */}
      {videos.length > 0 ? (
        <section aria-label="Music videos" className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
              Video
            </h2>
            <span className="font-mono-time text-[12.5px] text-[var(--text-muted)]">
              {videos.length}
            </span>
          </div>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {videos.map((video, idx) => (
              <button
                key={video.id}
                type="button"
                onClick={() => playTrack(video, videos, idx)}
                onContextMenu={(e) =>
                  openTrackContextMenu(e, {
                    track: video,
                    queue: videos,
                    index: idx,
                  })
                }
                className="mussy-focus-ring group flex w-[240px] shrink-0 cursor-pointer flex-col gap-2 text-left sm:w-[270px]"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-[14px] bg-[var(--bg-raised)] shadow-md">
                  {video.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={
                        upgradeArtworkUrl(video.coverUrl, { mode: "thumb" }) ??
                        video.coverUrl
                      }
                      alt={video.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={handleArtworkImgLoad}
                      onError={handleArtworkImgError}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Clapperboard size={28} className="text-[var(--text-muted)]" />
                    </div>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-black/70 text-white opacity-0 backdrop-blur-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--text-primary)]">
                    {formatCollabText(video.title)}
                  </p>
                  {video.albumTitle ? (
                    <p className="truncate text-[12px] text-[var(--text-muted)]">
                      {video.albumTitle}
                    </p>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5. Related Artists Circular Shelf */}
      {relatedArtists.length > 0 ? (
        <section aria-label="Related artists" className="space-y-3.5">
          <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
            {isVi ? "Nghệ sĩ liên quan" : "Fans might also like"}
          </h2>
          <div className="no-scrollbar flex gap-5 overflow-x-auto pb-2">
            {relatedArtists.map((rel) => (
              <Link
                key={rel.id}
                href={`/artist/${encodeURIComponent(rel.browseId || rel.name)}`}
                className="mussy-focus-ring group flex w-[132px] shrink-0 flex-col items-center gap-2.5 text-center sm:w-[148px]"
              >
                <div className="h-[132px] w-[132px] overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-md sm:h-[148px] sm:w-[148px]">
                  {rel.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={
                        upgradeArtworkUrl(rel.avatarUrl, { mode: "avatar" }) ??
                        rel.avatarUrl
                      }
                      alt={rel.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <User size={36} className="text-[var(--text-muted)]" />
                    </div>
                  )}
                </div>
                <div className="w-full space-y-0.5">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                    {rel.name}
                  </p>
                  {rel.subtitle ? (
                    <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                      {rel.subtitle}
                    </p>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* 6. About / Bio Section (Borderless + Source Link) */}
      {artist.bio ? (
        <section aria-label="About artist" className="space-y-2.5 pt-2">
          <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
            {isVi ? "Mô tả" : `${t.aboutArtist} ${artist.name}`}
          </h2>
          <p className="max-w-3xl whitespace-pre-line text-[14px] leading-relaxed text-[var(--text-secondary)]">
            {artist.bio}
          </p>
          {artist.bioSourceUrl ? (
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-[var(--text-muted)]">
              <span>{isVi ? "Nguồn:" : "Source:"}</span>
              {artist.bioSourceName ? (
                <span className="font-medium text-[var(--text-secondary)]">
                  {artist.bioSourceName}
                </span>
              ) : null}
              <a
                href={artist.bioSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mussy-focus-ring inline-flex items-center gap-1 break-all text-[var(--accent)] underline-offset-2 hover:underline"
              >
                <span>{artist.bioSourceUrl}</span>
                <ExternalLink size={12} strokeWidth={2} className="shrink-0" />
              </a>
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
