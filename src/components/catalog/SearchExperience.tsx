"use client";

import { Link } from "@/lib/router";
import { useSearchParams } from "@/lib/router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Disc3,
  Heart,
  Link2,
  Loader2,
  Pause,
  Play,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { TrackCard } from "@/components/catalog/TrackCard";
import { TrackRow } from "@/components/catalog/TrackRow";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { Button } from "@/components/ui/Button";
import { SearchResultsSkeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import type { ArtistSummary } from "@/lib/audio/artist-catalog";
import {
  GLOBAL_CURATED_TRACKS,
  GLOBAL_FEATURED_ARTISTS,
  VIETNAMESE_CURATED_TRACKS,
  VIETNAMESE_FEATURED_ARTISTS,
} from "@/lib/catalog/curated-youtube-catalog";
import {
  buildPersonalizedQuickPicks,
  hasTastePreferences,
  orderGenresForTaste,
  rankArtistsForTaste,
  TASTE_GENRES,
} from "@/lib/catalog/taste-profile";
import { buildAlbumHref } from "@/lib/utils/album-route";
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

type CategoryFilter = "all" | "tracks" | "artists" | "albums" | "playlists";

const SOURCE_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "Tất cả (Full bài)" },
  { id: "youtube_embed", label: "YouTube (Full)" },
  { id: "audius", label: "Audius (Full)" },
  { id: "archive_org", label: "Archive.org (Full)" },
  { id: "jamendo", label: "Jamendo (Full)" },
  { id: "deezer", label: "Deezer (30s)" },
  { id: "itunes", label: "iTunes (30s)" },
];

export interface SearchExperienceProps {
  localTracks: PlayerTrack[];
}

export function SearchExperience({ localTracks }: SearchExperienceProps) {
  const { language, t } = useTranslation();
  const isVi = language !== "en";
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get("q") ?? "";

  const categoryFilters: Array<{ id: CategoryFilter; label: string }> = [
    { id: "all", label: t.searchCategoryAll },
    { id: "tracks", label: t.searchCategoryTracks },
    { id: "artists", label: t.searchCategoryArtists },
    { id: "albums", label: t.searchCategoryAlbums },
    { id: "playlists", label: t.searchCategoryPlaylists },
  ];

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const followedArtists = useUserLibraryStore((s) => s.followedArtists);
  const tasteProfile = useUserLibraryStore((s) => s.tasteProfile);
  const tailoredQuickPickTracks = useUserLibraryStore(
    (s) => s.tailoredQuickPickTracks,
  );
  const setTasteModalOpen = useUserLibraryStore((s) => s.setTasteModalOpen);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const searchHistory = useUserLibraryStore((s) => s.searchHistory);
  const addSearchHistory = useUserLibraryStore((s) => s.addSearchHistory);
  const removeSearchHistory = useUserLibraryStore((s) => s.removeSearchHistory);
  const clearSearchHistory = useUserLibraryStore((s) => s.clearSearchHistory);

  const hasPersonalTaste = hasTastePreferences(tasteProfile);

  const curatedFallbackTracks = useMemo(
    () =>
      language === "en"
        ? [...GLOBAL_CURATED_TRACKS, ...VIETNAMESE_CURATED_TRACKS]
        : [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS],
    [language],
  );

  const quickPlayTracks = useMemo(
    () =>
      buildPersonalizedQuickPicks(
        tasteProfile,
        [
          ...tailoredQuickPickTracks,
          ...importedTracks,
          ...localTracks,
          ...curatedFallbackTracks,
        ],
        {
          likedTracks,
          recentlyPlayed,
          limit: 8,
        },
      ),
    [
      tasteProfile,
      tailoredQuickPickTracks,
      importedTracks,
      localTracks,
      curatedFallbackTracks,
      likedTracks,
      recentlyPlayed,
    ],
  );

  const personalizedArtists = useMemo(() => {
    const base =
      language === "en"
        ? [...GLOBAL_FEATURED_ARTISTS, ...VIETNAMESE_FEATURED_ARTISTS]
        : [...VIETNAMESE_FEATURED_ARTISTS, ...GLOBAL_FEATURED_ARTISTS];
    const knownByName = new Map(base.map((a) => [a.name.toLowerCase(), a]));
    const knownById = new Map(
      base.filter((a) => a.browseId).map((a) => [a.browseId!, a]),
    );

    const out: Array<{
      id: string;
      name: string;
      subtitle: string;
      avatarUrl: string;
    }> = [];
    const seen = new Set<string>();

    const pushArtist = (
      id: string,
      name: string,
      subtitle: string,
      avatarUrl: string,
    ) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        id: id.trim() || cleanName,
        name: cleanName,
        subtitle,
        avatarUrl,
      });
    };

    // 1. User's chosen favorite artists first
    const totalTaste = Math.max(
      tasteProfile.favoriteArtistIds.length,
      tasteProfile.favoriteArtistNames.length,
    );
    for (let i = 0; i < totalTaste; i += 1) {
      const id = tasteProfile.favoriteArtistIds[i] ?? "";
      const name = tasteProfile.favoriteArtistNames[i] ?? id;
      const known =
        knownById.get(id) ?? knownByName.get(name.trim().toLowerCase());
      pushArtist(
        known?.browseId || id || name,
        known?.name || name,
        known?.subtitle || (isVi ? "Nghệ sĩ bạn chọn" : "Your pick"),
        known?.avatarUrl || "",
      );
    }

    // 2. Followed artists next
    for (const followed of followedArtists) {
      const known =
        knownById.get(followed) ??
        knownByName.get(followed.trim().toLowerCase());
      pushArtist(
        known?.browseId || followed,
        known?.name || followed,
        known?.subtitle || (isVi ? "Đang theo dõi" : "Following"),
        known?.avatarUrl || "",
      );
    }

    // 3. Fill with curated artists ranked by taste profile
    const rankedBase = rankArtistsForTaste(
      tasteProfile,
      base,
      (a) => a.browseId || a.name,
      (a) => a.name,
    );
    for (const a of rankedBase) {
      pushArtist(a.browseId || a.name, a.name, a.subtitle, a.avatarUrl);
      if (out.length >= 8) break;
    }

    return out.slice(0, 8);
  }, [language, tasteProfile, followedArtists, isVi]);

  const orderedGenres = useMemo(
    () => orderGenresForTaste(tasteProfile, TASTE_GENRES),
    [tasteProfile],
  );
  const preferredGenreSet = useMemo(
    () => new Set(tasteProfile.favoriteGenreSlugs.map((s) => s.toLowerCase())),
    [tasteProfile.favoriteGenreSlugs],
  );

  const [draftQuery, setDraftQuery] = useState<{
    forUrl: string;
    value: string;
  } | null>(null);
  const query =
    draftQuery && draftQuery.forUrl === urlQuery ? draftQuery.value : urlQuery;
  const setQuery = (nextValue: string) => {
    setDraftQuery({ forUrl: urlQuery, value: nextValue });
  };
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [source, setSource] = useState<string>("youtube_embed");
  const playlists = useUserLibraryStore((s) => s.playlists);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [externalResults, setExternalResults] = useState<PlayerTrack[]>([]);
  const [foundArtist, setFoundArtist] = useState<ArtistSummary | null>(null);
  const [nextContinuation, setNextContinuation] = useState<string | null>(null);
  const [hasMoreResults, setHasMoreResults] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSearchRef = useRef<{ query: string; source: string } | null>(null);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const executeSearch = useCallback(
    async (
      rawQuery: string,
      selectedSource = source,
      recordHistory = false,
    ) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        abortRef.current?.abort();
        setExternalResults([]);
        setFoundArtist(null);
        setHasSearched(false);
        setErrorMsg(null);
        setLoading(false);
        setNextContinuation(null);
        setHasMoreResults(false);
        setLoadingMore(false);
        activeSearchRef.current = null;
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setErrorMsg(null);
      setHasSearched(true);
      setNextContinuation(null);
      setHasMoreResults(false);
      setLoadingMore(false);
      activeSearchRef.current = {
        query: trimmed,
        source: selectedSource || "youtube_embed",
      };

      if (recordHistory) {
        addSearchHistory(trimmed);
      }

      try {
        const params = new URLSearchParams({
          q: trimmed,
          source: selectedSource || "youtube_embed",
          limit: "30",
        });

        const [searchResOutcome, artistResOutcome] = await Promise.allSettled([
          fetch(`/api/external/search?${params.toString()}`, {
            signal: controller.signal,
          }),
          fetch(`/api/artists/search?q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        if (artistResOutcome.status === "fulfilled" && artistResOutcome.value.ok) {
          const artistJson = (await artistResOutcome.value.json().catch(() => null)) as {
            data?: { artist?: ArtistSummary | null } | null;
          } | null;
          setFoundArtist(artistJson?.data?.artist ?? null);
        } else {
          setFoundArtist(null);
        }

        if (searchResOutcome.status === "fulfilled") {
          const res = searchResOutcome.value;
          const json = (await res.json().catch(() => null)) as {
            data?: {
              tracks?: PlayerTrack[];
              continuation?: string | null;
              hasMore?: boolean;
            } | null;
            error?: { message?: string } | null;
          } | null;

          if (!res.ok || !json?.data) {
            setErrorMsg(json?.error?.message || "Search request failed.");
            setExternalResults([]);
            setNextContinuation(null);
            setHasMoreResults(false);
            return;
          }

          const cont = json.data.continuation ?? null;
          const more =
            typeof json.data.hasMore === "boolean"
              ? json.data.hasMore
              : Boolean(cont);
          setExternalResults(json.data.tracks ?? []);
          setNextContinuation(cont);
          setHasMoreResults(more);
        } else {
          setErrorMsg("Network error searching music catalogs.");
          setExternalResults([]);
          setNextContinuation(null);
          setHasMoreResults(false);
        }
      } catch (err) {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: unknown }).name === "AbortError"
        ) {
          return;
        }
        setErrorMsg("Network error searching music catalogs.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [addSearchHistory, source],
  );

  const loadMoreSearchResults = useCallback(async () => {
    const active = activeSearchRef.current;
    if (!active || !hasMoreResults || loadingMore || loading) return;

    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        q: active.query,
        source: active.source,
        limit: "30",
        offset: String(externalResults.length),
      });
      if (nextContinuation) {
        params.set("continuation", nextContinuation);
      }

      const res = await fetch(`/api/external/search?${params.toString()}`);
      if (
        !activeSearchRef.current ||
        activeSearchRef.current.query !== active.query ||
        activeSearchRef.current.source !== active.source
      ) {
        return;
      }

      const json = (await res.json().catch(() => null)) as {
        data?: {
          tracks?: PlayerTrack[];
          continuation?: string | null;
          hasMore?: boolean;
        } | null;
      } | null;

      if (!res.ok || !json?.data) {
        setHasMoreResults(false);
        return;
      }

      const incoming = json.data.tracks ?? [];
      const existingIds = new Set(externalResults.map((tr) => tr.id));
      const newTracks = incoming.filter((tr) => !existingIds.has(tr.id));
      if (newTracks.length > 0) {
        setExternalResults((prev) => {
          const seen = new Set(prev.map((tr) => tr.id));
          const unique = incoming.filter((tr) => !seen.has(tr.id));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }

      const nextCont = json.data.continuation ?? null;
      const moreFlag =
        typeof json.data.hasMore === "boolean"
          ? json.data.hasMore
          : Boolean(nextCont);
      setNextContinuation(nextCont);
      setHasMoreResults(
        moreFlag &&
          (newTracks.length > 0 ||
            Boolean(nextCont && nextCont !== nextContinuation)),
      );
    } catch {
      // Keep current results if pagination fails
    } finally {
      setLoadingMore(false);
    }
  }, [externalResults, hasMoreResults, loading, loadingMore, nextContinuation]);

  // Trigger search automatically when URL ?q=... param is provided
  useEffect(() => {
    const trimmed = urlQuery.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      void executeSearch(trimmed, source, true);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);

  // Cleanup timers & pending requests on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    if (!value.trim()) {
      void executeSearch("", source, false);
      return;
    }
    debounceRef.current = setTimeout(() => {
      void executeSearch(value, source, false);
    }, 380);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    void executeSearch(query, source, true);
  };

  // Combine matching local catalog / imported link tracks with external results
  const lowerQuery = query.trim().toLowerCase();
  const matchingLocal = lowerQuery
    ? [...importedTracks, ...localTracks].filter(
        (t) =>
          t.title.toLowerCase().includes(lowerQuery) ||
          t.artistName.toLowerCase().includes(lowerQuery) ||
          (t.mood?.toLowerCase().includes(lowerQuery) ?? false),
      )
    : [];

  const combinedResults: PlayerTrack[] = [];
  const seenIds = new Set<string>();
  for (const item of [...matchingLocal, ...externalResults]) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combinedResults.push(item);
  }

  const topResult = combinedResults[0] ?? null;
  const songRows = combinedResults;
  const topCover = upgradeArtworkUrl(topResult?.coverUrl);
  const isTopActive = Boolean(topResult && currentTrackId === topResult.id);
  const isTopPlaying =
    isTopActive &&
    (status === "playing" || status === "loading" || status === "buffering");
  const isTopLiked = Boolean(
    topResult && likedTracks.some((item) => item.id === topResult.id),
  );

  // Unique artists derived from search results
  const uniqueArtists = Array.from(
    new Map(
      combinedResults.map((t) => [
        t.artistName.trim().toLowerCase(),
        {
          id: t.artistId || t.artistName,
          name: t.artistName,
          coverUrl: t.coverUrl,
          trackCount: combinedResults.filter(
            (c) =>
              c.artistName.trim().toLowerCase() ===
              t.artistName.trim().toLowerCase(),
          ).length,
        },
      ]),
    ).values(),
  );

  // Unique albums derived from search results (grouping matching tracks)
  const uniqueAlbums = Array.from(
    combinedResults.reduce((acc, item) => {
      const albumTitle = item.albumTitle?.trim() || `${item.title} (Single)`;
      const key = albumTitle.toLowerCase();
      const existing = acc.get(key);
      if (existing) {
        existing.tracks.push(item);
        if (!existing.year && item.releaseYear) {
          existing.year = item.releaseYear;
        }
      } else {
        acc.set(key, {
          title: albumTitle,
          artistName: item.artistName,
          artistId: item.artistId,
          albumId: item.albumId,
          coverUrl: item.coverUrl,
          year: item.releaseYear ?? null,
          sourceProvider: item.sourceProvider,
          track: item,
          tracks: [item],
          isSingle: !item.albumTitle,
        });
      }
      return acc;
    }, new Map<string, {
      title: string;
      artistName: string;
      artistId: string | null;
      albumId: string | null;
      coverUrl: string | null;
      year: string | null;
      sourceProvider: string | undefined;
      track: PlayerTrack;
      tracks: PlayerTrack[];
      isSingle: boolean;
    }>()).values(),
  );

  const loadMoreControl = hasMoreResults ? (
    <div className="flex justify-center pt-2">
      <Button
        type="button"
        variant="secondary"
        size="md"
        disabled={loadingMore}
        onClick={() => {
          void loadMoreSearchResults();
        }}
        className="gap-2 rounded-full px-6"
      >
        {loadingMore ? (
          <Loader2 size={15} className="animate-spin" />
        ) : (
          <ChevronDown size={15} strokeWidth={1.75} />
        )}
        <span>
          {loadingMore
            ? isVi
              ? "Đang tìm thêm..."
              : "Loading more..."
            : isVi
              ? "Tìm thêm"
              : "Load more"}
        </span>
      </Button>
    </div>
  ) : null;

  // Matching playlists from library
  const matchingPlaylists = playlists.filter(
    (p) =>
      !lowerQuery ||
      p.title.toLowerCase().includes(lowerQuery) ||
      (p.description?.toLowerCase().includes(lowerQuery) ?? false),
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            {t.search}
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {t.searchSubtitle}
          </p>
        </div>

        <Link
          href="/import"
          className="mussy-focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
        >
          <Link2 size={14} strokeWidth={1.5} className="text-[var(--accent)]" />
          <span>{t.addFromLink}</span>
        </Link>
      </header>

      {/* Main Search Input + Provider Filters */}
      <section className="space-y-3">
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={16}
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              autoFocus
              aria-label="Search music"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder={t.searchInputPlaceholder}
              className="mussy-focus-ring h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-10 pl-10 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => handleQueryChange("")}
                className="mussy-focus-ring absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            ) : null}
          </div>
          <Button type="submit" variant="primary" size="md" className="h-11 px-5">
            {t.searchButton}
          </Button>
        </form>

        {/* Primary Spotify Category Filters */}
        <div
          role="group"
          aria-label="Category filters"
          className="flex flex-wrap items-center gap-2 pt-1"
        >
          {categoryFilters.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.id)}
                className={cn(
                  "mussy-focus-ring rounded-full px-4 py-1.5 text-[13px] font-semibold transition-[color,background-color,border-color,transform,box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-95",
                  active
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-md scale-[1.02]"
                    : "border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Secondary Source Filters (screen-reader accessible fallback for programmatic tests) */}
        <div className="sr-only" aria-label="Search sources">
          {SOURCE_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSource(item.id);
                if (query.trim()) {
                  void executeSearch(query, item.id, false);
                }
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Search History */}
      {!hasSearched && searchHistory.length > 0 ? (
        <section aria-label="Recent searches" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
              {t.recentSearches}
            </h2>
            <button
              type="button"
              onClick={() => clearSearchHistory()}
              className="mussy-focus-ring rounded-[6px] px-2 py-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {t.clearHistory}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {searchHistory.map((item) => (
              <div
                key={item}
                className="flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-3 pr-1.5 py-1"
              >
                <button
                  type="button"
                  onClick={() => {
                    setQuery(item);
                    void executeSearch(item, source, true);
                  }}
                  className="mussy-focus-ring flex items-center gap-1.5 text-[13px] text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  <Clock size={12} strokeWidth={1.5} className="text-[var(--text-muted)]" />
                  <span>{item}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove search ${item}`}
                  onClick={() => removeSearchHistory(item)}
                  className="mussy-focus-ring ml-1 flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                >
                  <X size={11} strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Loading / Error / Results / Browse */}
      {hasSearched ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3 text-[13px]">
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <Link2 size={15} className="shrink-0 text-[var(--accent)]" />
            <span>{t.missingTrackBanner}</span>
          </div>
          <Link
            href="/import"
            className="mussy-focus-ring inline-flex h-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
          >
            {t.pasteYoutubeNow}
          </Link>
        </div>
      ) : null}

      {loading ? (
        <SearchResultsSkeleton />
      ) : errorMsg ? (
        <StateCard icon={Search} title={t.searchError} description={errorMsg} />
      ) : hasSearched && combinedResults.length === 0 ? (
        <div className="space-y-4">
          <StateCard
            icon={Search}
            title={t.noTracksFound}
            description={t.noTracksFoundDesc}
          />
          <Link
            href="/import"
            className="mussy-focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3 text-[13px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90"
          >
            <Link2 size={14} strokeWidth={1.5} />
            <span>{t.pasteYoutubeInstead}</span>
          </Link>
        </div>
      ) : combinedResults.length > 0 && topResult ? (
        <div className="animate-content-reveal space-y-8">
          {category === "tracks" ? (
            /* Dedicated Songs View */
            <section aria-label={t.songs} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  {t.songs} ({combinedResults.length})
                </h2>
                <span className="text-[12px] text-[var(--text-muted)]">
                  {t.doubleClickToPlay}
                </span>
              </div>
              <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
                {songRows.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    queue={combinedResults}
                    index={idx}
                  />
                ))}
              </div>
              {loadMoreControl}
            </section>
          ) : category === "artists" ? (
            /* Dedicated Artists View */
            <section aria-label={t.artists} className="space-y-6">
              <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                {t.artists} ({uniqueArtists.length})
              </h2>

              {foundArtist ? (
                <Link
                  href={`/artist/${encodeURIComponent(foundArtist.id)}`}
                  className="animate-modal-surface group flex items-center justify-between rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 transition-[border-color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-[var(--bg-raised)]"
                >
                  <div className="flex min-w-0 items-center gap-5">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-lg">
                      {foundArtist.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={foundArtist.avatarUrl}
                          alt={foundArtist.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                          <User size={32} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-[22px] font-bold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                          {foundArtist.name}
                        </h3>
                        <CheckCircle2 size={18} className="shrink-0 text-[var(--accent)]" />
                      </div>
                      <p className="text-[13px] text-[var(--text-secondary)]">
                        {foundArtist.subtitle || t.verifiedArtist}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 pl-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-ink)] shadow-md transition-all group-hover:scale-105">
                      {t.viewArtistPage}
                    </span>
                  </div>
                </Link>
              ) : null}

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {uniqueArtists.map((artist) => (
                  <Link
                    key={artist.name}
                    href={`/artist/${encodeURIComponent(artist.id)}`}
                    className="group flex flex-col items-center rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 text-center transition-all duration-150 ease-[var(--ease-mussy)] hover:border-[var(--accent)] hover:bg-[var(--bg-raised)]"
                  >
                    <div className="relative mb-3 h-28 w-28 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-md transition-transform duration-200 group-hover:scale-105">
                      {artist.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={artist.coverUrl}
                          alt={artist.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                          <User size={36} />
                        </div>
                      )}
                    </div>
                    <h3 className="w-full truncate text-[15px] font-bold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                      {artist.name}
                    </h3>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {t.artistLabel} · {artist.trackCount} {t.songsCountLabel}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ) : category === "albums" ? (
            /* Dedicated Albums View */
            <section aria-label={t.albumLabel} className="space-y-4">
              <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                {t.albums} ({uniqueAlbums.length})
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {uniqueAlbums.map((album) => {
                  const albumHref = buildAlbumHref({
                    id: album.albumId,
                    title: album.title,
                    artistName: album.artistName,
                    artistId: album.artistId,
                    coverUrl: album.coverUrl,
                    year: album.year,
                    type: album.isSingle ? "single" : "album",
                    tracks: album.tracks,
                  });
                  return (
                    <div
                      key={album.title}
                      className="group relative flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] bg-[var(--bg-canvas)] shadow-md">
                        <Link
                          href={albumHref}
                          aria-label={`Open album ${album.title}`}
                          className="mussy-focus-ring block h-full w-full"
                        >
                          {album.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={album.coverUrl}
                              alt={album.title}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                              <Disc3 size={40} />
                            </div>
                          )}
                        </Link>
                        <button
                          type="button"
                          aria-label={`Play ${album.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            playTrack(album.tracks[0] ?? album.track, album.tracks.length > 0 ? album.tracks : combinedResults, 0);
                          }}
                          className="absolute right-2.5 bottom-2.5 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] opacity-0 shadow-lg transition-[transform,opacity] duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                        >
                          <Play size={18} fill="currentColor" />
                        </button>
                      </div>
                      <Link href={albumHref} className="mussy-focus-ring min-w-0 rounded-[4px] hover:underline">
                        <h4 className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                          {album.title}
                        </h4>
                      </Link>
                      <p className="truncate text-[12px] text-[var(--text-secondary)]">
                        {album.artistName} · {album.isSingle ? t.singleLabel : t.albumLabel}
                        {album.year ? ` · ${album.year}` : ""}
                      </p>
                    </div>
                  );
                })}
              </div>
              {loadMoreControl}
            </section>
          ) : category === "playlists" ? (
            /* Dedicated Playlists View */
            <section aria-label={t.playlists} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  {t.playlists} ({matchingPlaylists.length})
                </h2>
              </div>
              {matchingPlaylists.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {matchingPlaylists.map((pl) => (
                    <Link
                      key={pl.id}
                      href={`/library?playlist=${encodeURIComponent(pl.id)}`}
                      className="group flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-all hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] bg-gradient-to-br from-[var(--bg-raised)] to-[var(--bg-canvas)] shadow-md flex items-center justify-center text-[var(--accent)]">
                        <Disc3 size={44} />
                      </div>
                      <h4 className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {pl.title}
                      </h4>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        {pl.tracks.length} {t.songsFullUnit}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                <StateCard
                  icon={Disc3}
                  title={t.noPlaylistsMatch}
                  description={t.noPlaylistsMatchDesc}
                />
              )}
            </section>
          ) : (
            /* All View */
            <>
              {foundArtist ? (
                <section aria-label={t.artists} className="space-y-3">
                  <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                    {t.artists}
                  </h2>
                  <Link
                    href={`/artist/${encodeURIComponent(foundArtist.id)}`}
                    className="group flex items-center justify-between rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 transition-all duration-150 ease-[var(--ease-mussy)] hover:border-[var(--accent)] hover:bg-[var(--bg-raised)]"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-md">
                        {foundArtist.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={foundArtist.avatarUrl}
                            alt={foundArtist.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                            <User size={24} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-[18px] font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                            {foundArtist.name}
                          </h3>
                          <CheckCircle2 size={16} className="shrink-0 text-[var(--accent)]" />
                        </div>
                        <p className="truncate text-[12px] text-[var(--text-secondary)]">
                          {foundArtist.subtitle || t.artistLabel}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 pl-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-3 py-1.5 text-[12px] font-medium text-[var(--accent)] transition-colors group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-ink)]">
                        {t.viewArtistPage}
                      </span>
                    </div>
                  </Link>
                </section>
              ) : null}

              <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
                {/* Top Result Card (Spotify-style Hero) */}
                <section aria-label="Top result" className="space-y-3">
                  <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                    {t.topResult}
                  </h2>
                  <div
                    onClick={() =>
                      isTopActive
                        ? togglePlayPause()
                        : playTrack(topResult, combinedResults, 0)
                    }
                    onContextMenu={(e) =>
                      openTrackContextMenu(e, {
                        track: topResult,
                        queue: combinedResults,
                        index: 0,
                      })
                    }
                    className="group relative flex cursor-pointer flex-col justify-between rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)]"
                  >
                    <div className="space-y-4">
                      {topCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={topCover}
                          alt={topResult.title}
                          referrerPolicy="no-referrer"
                          onLoad={handleArtworkImgLoad}
                          onError={handleArtworkImgError}
                          className="h-24 w-24 rounded-[10px] border border-[var(--border-hairline)] object-cover"
                        />
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                          <Disc3 size={32} strokeWidth={1.5} className="text-[var(--text-muted)]" />
                        </div>
                      )}

                      <div className="space-y-1">
                        <h3 className="line-clamp-2 text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                          {topResult.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
                          <Link
                            href={`/artist/${encodeURIComponent(topResult.artistName)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="transition-colors hover:text-[var(--text-primary)]"
                          >
                            {topResult.artistName}
                          </Link>
                          {topResult.releaseYear ? (
                            <span className="font-mono-time text-[12px] text-[var(--text-muted)]">
                              · {topResult.releaseYear}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-label={isTopLiked ? "Unlike top result" : "Like top result"}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(topResult);
                        }}
                        className={cn(
                          "mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]",
                          isTopLiked ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
                        )}
                      >
                        <Heart
                          size={16}
                          strokeWidth={1.5}
                          fill={isTopLiked ? "currentColor" : "none"}
                        />
                      </button>

                      <button
                        type="button"
                        aria-label={
                          isTopPlaying ? `Pause ${topResult.title}` : `Play ${topResult.title}`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isTopActive) {
                            togglePlayPause();
                          } else {
                            playTrack(topResult, combinedResults, 0);
                          }
                        }}
                        className="mussy-focus-ring flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-md transition-opacity duration-150 ease-[var(--ease-mussy)] hover:opacity-90"
                      >
                        {isTopPlaying ? (
                          <Pause size={18} strokeWidth={1.5} />
                        ) : (
                          <Play size={18} strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Songs List */}
                <section aria-label="Songs" className="min-w-0 space-y-3">
                  <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                    {t.songs}
                  </h2>
                  <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
                    {songRows.slice(0, 8).map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        queue={combinedResults}
                        index={idx}
                      />
                    ))}
                  </div>
                </section>
              </div>

              {combinedResults.length > 8 ? (
                <section aria-label="More results" className="min-w-0 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                      {t.allMatchingReleases} ({combinedResults.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCategory("tracks")}
                      className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                    >
                      {t.songs}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {combinedResults.slice(8).map((track, idx) => (
                      <TrackCard
                        key={track.id}
                        track={track}
                        queue={combinedResults}
                        index={idx + 8}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {loadMoreControl}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Personalized Quick Play — strictly driven by user's taste profile & listening history */}
          {quickPlayTracks.length > 0 ? (
            <section aria-label={isVi ? "Gợi ý phát ngay" : "Quick play for you"} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                    {isVi ? "Gợi ý phát ngay" : "Quick play for you"}
                  </h2>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    {hasPersonalTaste
                      ? isVi
                        ? "Tự sắp xếp theo gu âm nhạc bạn đã chọn"
                        : "Sequenced from your personal taste picks"
                      : likedTracks.length > 0 || recentlyPlayed.length > 0
                        ? isVi
                          ? "Dựa trên bài đã thích & lịch sử nghe — chọn gu để chuẩn xác hơn"
                          : "Based on your likes & recent plays — set your taste for better picks"
                        : isVi
                          ? "Chọn nghệ sĩ & 3–5 bài hát yêu thích để gợi ý đúng gu của bạn"
                          : "Choose favorite artists & 3–5 songs to personalize quick play"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTasteModalOpen(true)}
                    className="mussy-focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-3 text-[12.5px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/18"
                  >
                    <Sparkles size={13} strokeWidth={2} />
                    <span>
                      {hasPersonalTaste
                        ? isVi
                          ? "Chọn lại gu"
                          : "Edit taste"
                        : isVi
                          ? "Chọn gu nhạc"
                          : "Pick your taste"}
                    </span>
                  </button>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      playTrack(quickPlayTracks[0]!, quickPlayTracks, 0)
                    }
                  >
                    <Play size={13} strokeWidth={1.75} />
                    <span>{t.playAll}</span>
                  </Button>
                </div>
              </div>

              <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
                {quickPlayTracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    queue={quickPlayTracks}
                    index={idx}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Personalized Artists Spotlight */}
          {personalizedArtists.length > 0 ? (
            <section
              aria-label={isVi ? "Nghệ sĩ dành cho bạn" : "Artists for you"}
              className="space-y-3"
            >
              <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                {hasPersonalTaste
                  ? isVi
                    ? "Nghệ sĩ hợp gu của bạn"
                    : "Artists matching your taste"
                  : isVi
                    ? "Nghệ sĩ nổi bật"
                    : "Featured artists"}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                {personalizedArtists.map((artist) => {
                  const safeAvatar = upgradeArtworkUrl(artist.avatarUrl, {
                    mode: "avatar",
                  });
                  return (
                    <Link
                      key={`${artist.id}-${artist.name}`}
                      href={`/artist/${encodeURIComponent(artist.id)}`}
                      className="group mussy-focus-ring flex flex-col items-center rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 text-center transition-colors hover:bg-[var(--bg-raised)]"
                    >
                      <div className="mb-2 h-16 w-16 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                        {safeAvatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={safeAvatar}
                            alt={artist.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                            <User size={22} />
                          </div>
                        )}
                      </div>
                      <span className="w-full truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                        {artist.name}
                      </span>
                      <span className="w-full truncate text-[11px] text-[var(--text-muted)]">
                        {artist.subtitle}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Personalized Genres */}
          <section aria-label="Browse all genres" className="space-y-4">
            <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
              {t.browseAll}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {orderedGenres.map((genre) => {
                const isPreferred = preferredGenreSet.has(genre.slug);
                const genreQuery = isVi
                  ? genre.searchQueryVi
                  : genre.searchQueryEn;
                return (
                  <button
                    key={genre.slug}
                    type="button"
                    onClick={() => {
                      setQuery(genreQuery);
                      void executeSearch(genreQuery, source, true);
                    }}
                    className={cn(
                      "mussy-focus-ring flex h-24 flex-col justify-between rounded-[12px] border p-4 text-left transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)]",
                      isPreferred
                        ? "border-[var(--accent)]/50 bg-[var(--accent)]/8"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-10 rounded-full"
                        style={{ backgroundColor: genre.accentColor }}
                      />
                      {isPreferred ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent)]">
                          <Check size={10} strokeWidth={2.5} />
                          <span>{isVi ? "Gu bạn" : "Your pick"}</span>
                        </span>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-[var(--text-primary)]">
                        {isVi ? genre.nameVi : genre.nameEn}
                      </span>
                      <span className="block truncate text-[11.5px] text-[var(--text-muted)]">
                        {isVi ? genre.taglineVi : genre.taglineEn}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
