"use client";

import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronLeft,
  Clapperboard,
  Disc3,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  Search,
  Share2,
  Shuffle,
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
import {
  ArtistProfileSkeleton,
  TrackRowSkeleton,
} from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import type { ArtistProfile, ArtistRelease } from "@/lib/audio/artist-catalog";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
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
const LOAD_MORE_STEP = 10;

type TrackFilterTab = "all" | "solo" | "collabs";

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function isCollaborationTrack(track: PlayerTrack, artistName: string): boolean {
  const titleLower = track.title.toLowerCase();
  if (
    /\b(ft\.?|feat\.?|featuring)\b/i.test(titleLower) ||
    titleLower.includes("cùng với") ||
    /\s+x\s+/i.test(titleLower)
  ) {
    return true;
  }

  const sub = (track.albumTitle ?? "").trim();
  if (!sub) return false;
  const normalizedArtist = normalizeSearchText(artistName);
  const normalizedSub = normalizeSearchText(sub);
  if (normalizedSub === normalizedArtist) return false;

  if (
    /\b(ft\.?|feat\.?|featuring)\b/i.test(sub) ||
    sub.toLowerCase().includes("cùng với") ||
    /\s+(và|and|with|&|x)\s+/i.test(sub) ||
    sub.includes(",")
  ) {
    return true;
  }
  return false;
}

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
  const [trackFilter, setTrackFilter] = useState<TrackFilterTab>("all");
  const [selectedRelease, setSelectedRelease] = useState<ArtistRelease | null>(
    null,
  );
  const [releaseTracks, setReleaseTracks] = useState<PlayerTrack[]>([]);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trackQuery, setTrackQuery] = useState("");
  const [savedAll, setSavedAll] = useState(false);
  const [tapSeq, setTapSeq] = useState<Record<string, number>>({});

  const pulseButton = (key: string) => {
    setTapSeq((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  };

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const releasePanelRef = useRef<HTMLDivElement | null>(null);

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const addImportedTracks = useUserLibraryStore((s) => s.addImportedTracks);
  const toggleFollowArtist = useUserLibraryStore((s) => s.toggleFollowArtist);
  const isFollowingArtist = useUserLibraryStore((s) => s.isFollowingArtist);
  const { toast } = useToast();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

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
        setTrackFilter("all");
        setSelectedRelease(null);
        setReleaseTracks([]);
        setTrackQuery("");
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

  const { soloTracks, collabTracks } = useMemo(() => {
    const artistName = artist?.name ?? "";
    const solo: PlayerTrack[] = [];
    const collab: PlayerTrack[] = [];
    for (const track of tracks) {
      if (isCollaborationTrack(track, artistName)) {
        collab.push(track);
      } else {
        solo.push(track);
      }
    }
    return { soloTracks: solo, collabTracks: collab };
  }, [tracks, artist?.name]);

  const baseTracks = useMemo(() => {
    if (trackFilter === "solo") return soloTracks;
    if (trackFilter === "collabs") return collabTracks;
    return tracks;
  }, [trackFilter, tracks, soloTracks, collabTracks]);

  const filteredTracks = useMemo(() => {
    const needle = normalizeSearchText(trackQuery);
    if (!needle) return baseTracks;
    return baseTracks.filter((track) => {
      const titleMatch = normalizeSearchText(track.title).includes(needle);
      const albumMatch = track.albumTitle
        ? normalizeSearchText(track.albumTitle).includes(needle)
        : false;
      return titleMatch || albumMatch;
    });
  }, [baseTracks, trackQuery]);

  const visibleTracks = filteredTracks.slice(0, visibleCount);
  const remainingTracks = Math.max(0, filteredTracks.length - visibleTracks.length);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const isCurrentArtistPlaying = Boolean(
    currentTrackId &&
      tracks.some((tr) => tr.id === currentTrackId) &&
      (status === "playing" || status === "loading" || status === "buffering"),
  );

  const handlePlayAll = (shuffleMode = false) => {
    if (tracks.length === 0) return;
    if (!shuffleMode && isCurrentArtistPlaying) {
      togglePlayPause();
      return;
    }
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    const startIdx = shuffleMode
      ? Math.floor(Math.random() * tracks.length)
      : 0;
    playTrack(tracks[startIdx]!, tracks, startIdx);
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

  const handleOpenRelease = async (release: ArtistRelease) => {
    setSelectedRelease(release);
    setReleaseTracks([]);
    setReleaseLoading(true);
    requestAnimationFrame(() => {
      releasePanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
    try {
      const params = new URLSearchParams();
      if (release.browseId) params.set("browseId", release.browseId);
      if (release.playlistId) params.set("playlistId", release.playlistId);
      if (artist?.name) params.set("artistName", artist.name);
      params.set("albumTitle", release.title);
      if (release.coverUrl) params.set("coverUrl", release.coverUrl);
      const res = await fetch(`/api/artists/release?${params.toString()}`);
      const json = (await res.json()) as {
        data?: { tracks?: PlayerTrack[] };
      };
      setReleaseTracks(json.data?.tracks ?? []);
    } catch {
      setReleaseTracks([]);
    } finally {
      setReleaseLoading(false);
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
              disabled={tracks.length === 0}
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
              disabled={tracks.length === 0}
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
                  const active = trackFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        setTrackFilter(pill.id);
                        setVisibleCount(INITIAL_VISIBLE_TRACKS);
                      }}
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
            <div className="flex items-center gap-2">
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
                    value={trackQuery}
                    onChange={(e) => {
                      setTrackQuery(e.target.value);
                      setVisibleCount(INITIAL_VISIBLE_TRACKS);
                    }}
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
                      setTrackQuery("");
                      setVisibleCount(INITIAL_VISIBLE_TRACKS);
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
              isVi
                ? `Không tìm thấy bài hát khớp "${trackQuery.trim()}"`
                : `No tracks matching "${trackQuery.trim()}"`
            }
            description={
              isVi
                ? "Thử từ khóa ngắn hơn hoặc xóa bộ lọc để xem toàn bộ bài hát."
                : "Try a shorter keyword or clear the filter to view all tracks."
            }
            actionLabel={isVi ? "Xóa tìm kiếm" : "Clear search"}
            onAction={() => {
              setTrackQuery("");
              setVisibleCount(INITIAL_VISIBLE_TRACKS);
            }}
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
                  <span>{isVi ? "Xem thêm" : "Show more"}</span>
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Inline Album / Single Detail Drawer */}
      {selectedRelease ? (
        <section
          ref={releasePanelRef}
          aria-label="Selected release tracklist"
          className="animate-page-enter space-y-4 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-md">
                {selectedRelease.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedRelease.coverUrl}
                    alt={selectedRelease.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Disc3 size={28} className="text-[var(--text-muted)]" />
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  {selectedRelease.type === "album"
                    ? "Album"
                    : selectedRelease.type === "ep"
                      ? "EP"
                      : isVi
                        ? "Đĩa đơn"
                        : "Single"}
                  {selectedRelease.year ? ` • ${selectedRelease.year}` : ""}
                </p>
                <h3 className="truncate text-[18px] font-bold text-[var(--text-primary)] sm:text-[20px]">
                  {selectedRelease.title}
                </h3>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  {releaseLoading
                    ? isVi
                      ? "Đang tải danh sách bài..."
                      : "Loading tracks..."
                    : `${releaseTracks.length} ${isVi ? "bài hát" : "tracks"}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {releaseTracks.length > 0 ? (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  onClick={() => playTrack(releaseTracks[0]!, releaseTracks, 0)}
                  className="gap-1.5 rounded-full"
                >
                  <Play size={14} fill="currentColor" strokeWidth={0} />
                  <span>{isVi ? "Phát toàn bộ" : "Play all"}</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedRelease(null)}
                className="gap-1 rounded-full"
              >
                <X size={14} strokeWidth={1.75} />
                <span>{isVi ? "Đóng" : "Close"}</span>
              </Button>
            </div>
          </div>

          {releaseLoading ? (
            <TrackRowSkeleton count={4} bare className="pt-2" />
          ) : releaseTracks.length === 0 ? (
            <StateCard
              icon={Disc3}
              title={isVi ? "Chưa tải được danh sách bài" : "Could not load tracks"}
              description={
                isVi
                  ? "Bạn có thể nghe toàn bộ bài hát ở mục Phổ biến phía trên."
                  : "Browse the Popular section above to play available tracks."
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]/60 pt-1">
              {releaseTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  queue={releaseTracks}
                  index={idx}
                  showSourceBadge={false}
                />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* 2. Singles & EPs Horizontal Shelf */}
      {singles.length > 0 ? (
        <section aria-label="Singles and EPs" className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
              {isVi ? "Đĩa đơn" : "Singles & EPs"}
            </h2>
            <span className="font-mono-time text-[12.5px] text-[var(--text-muted)]">
              {singles.length}
            </span>
          </div>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {singles.map((release) => (
              <button
                key={release.id}
                type="button"
                onClick={() => void handleOpenRelease(release)}
                className="mussy-focus-ring group flex w-[152px] shrink-0 flex-col gap-2 text-left sm:w-[172px]"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-[14px] bg-[var(--bg-raised)] shadow-md">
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
                    className="absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {release.title}
                  </p>
                  <p className="truncate text-[12px] text-[var(--text-muted)]">
                    {release.year ?? release.subtitle ?? (isVi ? "Đĩa đơn" : "Single")}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3. Albums Horizontal Shelf */}
      {albums.length > 0 ? (
        <section aria-label="Albums" className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
              Albums
            </h2>
            <span className="font-mono-time text-[12.5px] text-[var(--text-muted)]">
              {albums.length}
            </span>
          </div>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
            {albums.map((release) => (
              <button
                key={release.id}
                type="button"
                onClick={() => void handleOpenRelease(release)}
                className="mussy-focus-ring group flex w-[152px] shrink-0 flex-col gap-2 text-left sm:w-[172px]"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-[14px] bg-[var(--bg-raised)] shadow-md">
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
                    className="absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {release.title}
                  </p>
                  <p className="truncate text-[12px] text-[var(--text-muted)]">
                    {release.year ?? release.subtitle ?? "Album"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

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
