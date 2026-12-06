"use client";

import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Clock,
  Disc3,
  Link2,
  Loader2,
  Play,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import type { ArtistSummary } from "@/lib/audio/artist-catalog";
import { formatCollabText } from "@/lib/utils/artist-credits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useAuthStore } from "@/stores/auth-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export function TopBar() {
  const router = useRouter();
  const authStatus = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const { language, t } = useTranslation();
  const isVi = language === "vi";

  const playTrack = usePlayerStore((s) => s.playTrack);
  const recentSearches = useUserLibraryStore((s) => s.searchHistory);
  const addRecentSearch = useUserLibraryStore((s) => s.addSearchHistory);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<PlayerTrack[]>([]);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), 185);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Auto-load live preview results as user types (debounced 260ms)
  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    if (!open) setOpen(true);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const trimmed = nextValue.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setTracks([]);
      setArtists([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const [trackRes, artistRes] = await Promise.all([
          fetch(
            `/api/external/search?source=youtube_embed&limit=6&q=${encodeURIComponent(trimmed)}`,
            { signal: controller.signal },
          ),
          fetch(`/api/artists/search?q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        const trackJson = trackRes.ok
          ? ((await trackRes.json()) as {
              data?: { tracks?: PlayerTrack[] };
              tracks?: PlayerTrack[];
            })
          : null;
        const artistJson = artistRes.ok
          ? ((await artistRes.json()) as {
              data?: { artists?: ArtistSummary[] };
              artists?: ArtistSummary[];
            })
          : null;

        if (controller.signal.aborted) return;

        const nextTracks = trackJson?.data?.tracks ?? trackJson?.tracks ?? [];
        const nextArtists = (
          artistJson?.data?.artists ??
          artistJson?.artists ??
          []
        ).slice(0, 3);

        setTracks(nextTracks);
        setArtists(nextArtists);
      } catch (err) {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: unknown }).name === "AbortError"
        ) {
          return;
        }
        setTracks([]);
        setArtists([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 260);
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setOpen(false);
      router.push("/search");
      return;
    }
    addRecentSearch(trimmed);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const trimmedQuery = query.trim();
  const hasPreviewResults = artists.length > 0 || tracks.length > 0;
  const showDropdown =
    rendered && (trimmedQuery.length > 0 || recentSearches.length > 0);

  return (
    <header className="mussy-dock-glass sticky top-9 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-rail)] px-4 transition-[background-color,border-color] duration-200 md:relative md:top-0 md:px-6 lg:px-8">
      <div className="flex items-center gap-3 md:hidden">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
      </div>

      {/* Live Inline TopBar Search + Auto-Load Preview Dropdown */}
      <div
        ref={searchBoxRef}
        className="relative hidden w-full max-w-md min-w-0 md:block"
      >
        <form onSubmit={handleSubmit} className="relative flex items-center">
          <Search
            size={15}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 text-[var(--text-muted)]"
          />
          <input
            ref={inputRef}
            type="search"
            aria-label="Search tracks, artists, albums"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="mussy-focus-ring h-9 w-full min-w-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-9 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]"
          />
          {loading ? (
            <Loader2
              size={14}
              className="pointer-events-none absolute right-3 animate-spin text-[var(--text-muted)]"
            />
          ) : query ? (
            <button
              type="button"
              aria-label={isVi ? "Xóa tìm kiếm" : "Clear search"}
              onClick={() => {
                setQuery("");
                setTracks([]);
                setArtists([]);
                inputRef.current?.focus();
              }}
              className="mussy-focus-ring absolute right-2 flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <X size={13} strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              title={isVi ? "Mở bảng lệnh nhanh (Ctrl + K)" : "Open Command Palette (Ctrl + K)"}
              onClick={() => window.dispatchEvent(new Event("mussy:open-command-palette"))}
              className="mussy-focus-ring absolute right-2.5 hidden cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Ctrl K
            </button>
          )}
        </form>

        {showDropdown ? (
          <div
            role="region"
            aria-label={isVi ? "Gợi ý tìm kiếm nhanh" : "Quick search suggestions"}
            data-state={open ? "open" : "closed"}
            onAnimationEnd={(e) => {
              if (!open && e.target === e.currentTarget) {
                setRendered(false);
              }
            }}
            className={cn(
              "mussy-dock-glass mussy-frame absolute top-11 left-0 z-40 w-full min-w-[360px] max-w-[460px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.48)]",
              open
                ? "animate-popover-enter origin-top"
                : "animate-popover-exit pointer-events-none origin-top",
            )}
          >
            {trimmedQuery.length < 2 ? (
              <div className="p-3.5">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {isVi ? "Tìm kiếm gần đây" : "Recent searches"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.slice(0, 6).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        handleQueryChange(term);
                        inputRef.current?.focus();
                      }}
                      className="mussy-focus-ring inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      <Clock size={11} className="text-[var(--text-muted)]" />
                      <span className="max-w-[180px] truncate">{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-h-[420px] overflow-y-auto p-2">
                {loading && !hasPreviewResults ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-[var(--text-muted)]">
                    <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
                    <span>
                      {isVi ? "Đang tìm nhanh..." : "Searching..."}
                    </span>
                  </div>
                ) : !loading && !hasPreviewResults ? (
                  <div className="py-7 text-center text-[13px] text-[var(--text-muted)]">
                    {isVi
                      ? `Không tìm thấy kết quả cho "${trimmedQuery}"`
                      : `No results found for "${trimmedQuery}"`}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Matching Artists */}
                    {artists.length > 0 ? (
                      <div className="space-y-1">
                        <p className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {isVi ? "Nghệ sĩ" : "Artists"}
                        </p>
                        {artists.map((artist) => {
                          const avatar = upgradeArtworkUrl(artist.avatarUrl, {
                            mode: "avatar",
                          });
                          return (
                            <Link
                              key={artist.id}
                              href={`/artist/${encodeURIComponent(artist.browseId || artist.name)}`}
                              onClick={() => {
                                addRecentSearch(artist.name);
                                setOpen(false);
                              }}
                              className="mussy-focus-ring flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-[var(--bg-raised)]"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
                                {avatar ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={avatar}
                                    alt={artist.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <User size={15} className="text-[var(--text-muted)]" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                                  {artist.name}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  {artist.subtitle ?? (isVi ? "Nghệ sĩ" : "Artist")}
                                </p>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Matching Tracks */}
                    {tracks.length > 0 ? (
                      <div className="space-y-0.5">
                        <p className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {isVi ? "Bài hát" : "Songs"}
                        </p>
                        {tracks.map((track, idx) => {
                          const cover = upgradeArtworkUrl(track.coverUrl, {
                            mode: "thumb",
                            size: 160,
                          });
                          return (
                            <button
                              key={track.id}
                              type="button"
                              onClick={() => {
                                addRecentSearch(trimmedQuery);
                                playTrack(track, tracks, idx);
                                setOpen(false);
                              }}
                              className="mussy-focus-ring group flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-raised)]"
                            >
                              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
                                {cover ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={cover}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onLoad={handleArtworkImgLoad}
                                    onError={handleArtworkImgError}
                                    className="h-full w-full object-cover transition-opacity group-hover:opacity-45"
                                  />
                                ) : (
                                  <Disc3 size={15} className="text-[var(--text-muted)]" />
                                )}
                                <Play
                                  size={14}
                                  fill="currentColor"
                                  strokeWidth={0}
                                  className="pointer-events-none absolute text-[var(--accent)] opacity-0 transition-opacity group-hover:opacity-100"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                  {formatCollabText(track.title)}
                                </p>
                                <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                                  {formatCollabText(track.artistName)}
                                </p>
                              </div>
                              {track.durationSec > 0 ? (
                                <span className="font-mono-time shrink-0 text-[11px] text-[var(--text-muted)]">
                                  {formatDuration(track.durationSec)}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                )}

                {/* View all results footer */}
                <div className="mt-2 border-t border-[var(--border-hairline)] pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      addRecentSearch(trimmedQuery);
                      setOpen(false);
                      router.push(`/search?q=${encodeURIComponent(trimmedQuery)}`);
                    }}
                    className="mussy-focus-ring flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[12.5px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--bg-raised)]"
                  >
                    <span className="truncate">
                      {isVi
                        ? `Xem tất cả kết quả cho "${trimmedQuery}"`
                        : `See all results for "${trimmedQuery}"`}
                    </span>
                    <ArrowRight size={14} className="shrink-0" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/import"
          aria-label="Add music from link"
          className="mussy-focus-ring inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 text-[13px] font-medium text-[var(--text-primary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:bg-[var(--bg-card)] active:scale-[0.97] sm:px-3"
        >
          <Link2 size={15} strokeWidth={1.5} className="text-[var(--accent)]" />
          <span className="hidden sm:inline">{t.addLink}</span>
        </Link>
      </div>
    </header>
  );
}
