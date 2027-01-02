"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Disc3,
  Loader2,
  Music2,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  GLOBAL_CURATED_TRACKS,
  GLOBAL_FEATURED_ARTISTS,
  VIETNAMESE_CURATED_TRACKS,
  VIETNAMESE_FEATURED_ARTISTS,
} from "@/lib/catalog/curated-youtube-catalog";
import {
  buildPersonalizedQuickPicks,
  fetchDesktopTailoredCandidates,
  getTrackDedupeKey,
  TASTE_GENRES,
  TASTE_MAX_FAVORITE_TRACKS,
  TASTE_MIN_FAVORITE_TRACKS,
  type UserTasteProfile,
} from "@/lib/catalog/taste-profile";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import { useTranslation } from "@/stores/language-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

type StepId = 0 | 1 | 2;

interface ArtistChoice {
  id: string;
  name: string;
  subtitle: string;
  avatarUrl: string;
}

function getAllCuratedArtists(language: "vi" | "en"): ArtistChoice[] {
  const ordered =
    language === "en"
      ? [...GLOBAL_FEATURED_ARTISTS, ...VIETNAMESE_FEATURED_ARTISTS]
      : [...VIETNAMESE_FEATURED_ARTISTS, ...GLOBAL_FEATURED_ARTISTS];
  return ordered.map((a) => ({
    id: a.browseId || a.name,
    name: a.name,
    subtitle: a.subtitle,
    avatarUrl: a.avatarUrl,
  }));
}

export function TasteOnboardingModal() {
  const { language } = useTranslation();
  const isVi = language !== "en";
  const toastCtx = useOptionalToast();

  const open = useUserLibraryStore((s) => s.tasteModalOpen);
  const setOpen = useUserLibraryStore((s) => s.setTasteModalOpen);
  const savedProfile = useUserLibraryStore((s) => s.tasteProfile);
  const setTasteProfile = useUserLibraryStore((s) => s.setTasteProfile);
  const setTailoredQuickPickTracks = useUserLibraryStore(
    (s) => s.setTailoredQuickPickTracks,
  );
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);

  const [step, setStep] = useState<StepId>(0);
  const [selectedArtists, setSelectedArtists] = useState<ArtistChoice[]>([]);
  const [selectedGenreSlugs, setSelectedGenreSlugs] = useState<string[]>([]);
  const [selectedTracks, setSelectedTracks] = useState<PlayerTrack[]>([]);
  const [limitHint, setLimitHint] = useState<string | null>(null);

  // Step 1 artist search state
  const [artistQuery, setArtistQuery] = useState("");
  const [searchingArtists, setSearchingArtists] = useState(false);
  const [searchedArtists, setSearchedArtists] = useState<ArtistChoice[]>([]);

  // Step 3 song candidates & live search state
  const [songQuery, setSongQuery] = useState("");
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [fetchedCandidates, setFetchedCandidates] = useState<PlayerTrack[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [searchedSongs, setSearchedSongs] = useState<PlayerTrack[]>([]);

  const wasOpenRef = useRef(false);
  const curatedArtists = useMemo(
    () => getAllCuratedArtists(language),
    [language],
  );

  // Hydrate modal draft state from saved taste profile each time modal opens
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const byId = new Map(curatedArtists.map((a) => [a.id, a]));
      const byName = new Map(
        curatedArtists.map((a) => [a.name.toLowerCase(), a]),
      );

      const restoredArtists: ArtistChoice[] = [];
      const seenArtistKeys = new Set<string>();
      const ids = savedProfile.favoriteArtistIds;
      const names = savedProfile.favoriteArtistNames;
      const total = Math.max(ids.length, names.length);

      for (let i = 0; i < total; i += 1) {
        const id = ids[i] ?? names[i] ?? "";
        const name = names[i] ?? ids[i] ?? "";
        if (!name && !id) continue;
        const known = byId.get(id) ?? byName.get(name.toLowerCase());
        const choice: ArtistChoice = known ?? {
          id: id || name,
          name: name || id,
          subtitle: isVi ? "Nghệ sĩ" : "Artist",
          avatarUrl: "",
        };
        const dedupeKey = choice.name.toLowerCase();
        if (!seenArtistKeys.has(dedupeKey)) {
          seenArtistKeys.add(dedupeKey);
          restoredArtists.push(choice);
        }
      }

      setStep(0);
      setSelectedArtists(restoredArtists);
      setSelectedGenreSlugs([...savedProfile.favoriteGenreSlugs]);
      setSelectedTracks(
        savedProfile.favoriteTracks.slice(0, TASTE_MAX_FAVORITE_TRACKS),
      );
      setLimitHint(null);
      setArtistQuery("");
      setSearchedArtists([]);
      setSongQuery("");
      setSearchedSongs([]);
      setFetchedCandidates([]);
    }
    wasOpenRef.current = open;
  }, [open, savedProfile, curatedArtists, isVi]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  // Live artist search on Step 1
  useEffect(() => {
    if (!open || step !== 0) return;
    const trimmed = artistQuery.trim();
    if (!trimmed) {
      setSearchingArtists(false);
      setSearchedArtists([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingArtists(true);
      try {
        const [artistRes, tracksRes] = await Promise.allSettled([
          fetch(`/api/artists/search?q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          }),
          fetch(
            `/api/external/search?q=${encodeURIComponent(trimmed)}&source=youtube_embed&limit=12`,
            { signal: controller.signal },
          ),
        ]);
        if (controller.signal.aborted) return;

        const out: ArtistChoice[] = [];
        const seen = new Set<string>();

        if (artistRes.status === "fulfilled" && artistRes.value.ok) {
          const json = (await artistRes.value.json().catch(() => null)) as {
            data?: {
              artist?: {
                id?: string;
                name?: string;
                subtitle?: string | null;
                avatarUrl?: string | null;
              } | null;
            } | null;
          } | null;
          const matched = json?.data?.artist;
          if (matched?.name) {
            const key = matched.name.trim().toLowerCase();
            seen.add(key);
            out.push({
              id: matched.id || matched.name,
              name: matched.name,
              subtitle: matched.subtitle || (isVi ? "Nghệ sĩ" : "Artist"),
              avatarUrl: matched.avatarUrl || "",
            });
          }
        }

        if (tracksRes.status === "fulfilled" && tracksRes.value.ok) {
          const json = (await tracksRes.value.json().catch(() => null)) as {
            data?: { tracks?: PlayerTrack[] } | null;
          } | null;
          for (const tr of json?.data?.tracks ?? []) {
            const name = tr.artistName.trim();
            if (!name) continue;
            const key = name.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
              id: tr.artistId || name,
              name,
              subtitle: isVi ? "Nghệ sĩ" : "Artist",
              avatarUrl: tr.coverUrl || "",
            });
            if (out.length >= 10) break;
          }
        }

        setSearchedArtists(out);
      } catch {
        // Keep current state if offline or aborted
      } finally {
        if (!controller.signal.aborted) setSearchingArtists(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, step, artistQuery, isVi]);

  // Fetch tailored song candidates when entering Step 3
  useEffect(() => {
    if (!open || step !== 2) return;
    if (process.env.NODE_ENV === "test") return;

    const draftProfile: UserTasteProfile = {
      completed: false,
      favoriteArtistIds: selectedArtists.map((a) => a.id),
      favoriteArtistNames: selectedArtists.map((a) => a.name),
      favoriteGenreSlugs: selectedGenreSlugs,
      favoriteTrackIds: selectedTracks.map((t) => t.id),
      favoriteTracks: selectedTracks,
      updatedAtMs: 0,
    };

    const controller = new AbortController();
    setLoadingCandidates(true);
    void fetchDesktopTailoredCandidates(draftProfile, language, controller.signal)
      .then((tracks) => {
        if (!controller.signal.aborted && tracks.length > 0) {
          setFetchedCandidates(tracks);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCandidates(false);
      });

    return () => controller.abort();
    // Only re-fetch when entering step 2 or when artist/genre picks change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, selectedArtists, selectedGenreSlugs, language]);

  // Live song search on Step 3
  useEffect(() => {
    if (!open || step !== 2) return;
    const trimmed = songQuery.trim();
    if (!trimmed) {
      setSearchingSongs(false);
      setSearchedSongs([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingSongs(true);
      try {
        const res = await fetch(
          `/api/external/search?q=${encodeURIComponent(trimmed)}&source=youtube_embed&limit=15`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (res.ok) {
          const json = (await res.json().catch(() => null)) as {
            data?: { tracks?: PlayerTrack[] } | null;
          } | null;
          setSearchedSongs(Array.isArray(json?.data?.tracks) ? json.data.tracks : []);
        }
      } catch {
        // Ignore network/abort errors
      } finally {
        if (!controller.signal.aborted) setSearchingSongs(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, step, songQuery]);

  // Build ranked song pool for Step 3 immediately (zero blank state while live fetch runs)
  const rankedSongCandidates = useMemo(() => {
    const basePool =
      language === "en"
        ? [...GLOBAL_CURATED_TRACKS, ...VIETNAMESE_CURATED_TRACKS]
        : [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS];
    const draftProfile: UserTasteProfile = {
      completed: false,
      favoriteArtistIds: selectedArtists.map((a) => a.id),
      favoriteArtistNames: selectedArtists.map((a) => a.name),
      favoriteGenreSlugs: selectedGenreSlugs,
      favoriteTrackIds: [],
      favoriteTracks: [],
      updatedAtMs: 0,
    };
    return buildPersonalizedQuickPicks(
      draftProfile,
      [...fetchedCandidates, ...likedTracks, ...recentlyPlayed, ...basePool],
      { likedTracks, recentlyPlayed, limit: 30 },
    );
  }, [
    language,
    selectedArtists,
    selectedGenreSlugs,
    fetchedCandidates,
    likedTracks,
    recentlyPlayed,
  ]);

  if (!open || typeof document === "undefined") return null;

  const isArtistSelected = (artist: ArtistChoice) =>
    selectedArtists.some(
      (item) =>
        item.id === artist.id ||
        item.name.toLowerCase() === artist.name.toLowerCase(),
    );

  const toggleArtist = (artist: ArtistChoice) => {
    setSelectedArtists((prev) => {
      const exists = prev.some(
        (item) =>
          item.id === artist.id ||
          item.name.toLowerCase() === artist.name.toLowerCase(),
      );
      if (exists) {
        return prev.filter(
          (item) =>
            item.id !== artist.id &&
            item.name.toLowerCase() !== artist.name.toLowerCase(),
        );
      }
      return [...prev, artist];
    });
  };

  const toggleGenre = (slug: string) => {
    setSelectedGenreSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const isTrackSelected = (track: PlayerTrack) => {
    const key = getTrackDedupeKey(track);
    return selectedTracks.some((t) => getTrackDedupeKey(t) === key);
  };

  const toggleTrack = (track: PlayerTrack) => {
    const key = getTrackDedupeKey(track);
    setSelectedTracks((prev) => {
      const exists = prev.some((t) => getTrackDedupeKey(t) === key);
      if (exists) {
        setLimitHint(null);
        return prev.filter((t) => getTrackDedupeKey(t) !== key);
      }
      if (prev.length >= TASTE_MAX_FAVORITE_TRACKS) {
        setLimitHint(
          isVi
            ? `Tối đa ${TASTE_MAX_FAVORITE_TRACKS} bài — bỏ chọn 1 bài nếu muốn đổi`
            : `Maximum ${TASTE_MAX_FAVORITE_TRACKS} songs — unselect one to swap`,
        );
        return prev;
      }
      setLimitHint(null);
      return [...prev, track];
    });
  };

  const handleSave = () => {
    if (selectedTracks.length < TASTE_MIN_FAVORITE_TRACKS) return;
    const nextProfile: UserTasteProfile = {
      completed: true,
      favoriteArtistIds: selectedArtists.map((a) => a.id),
      favoriteArtistNames: selectedArtists.map((a) => a.name),
      favoriteGenreSlugs: [...selectedGenreSlugs],
      favoriteTrackIds: selectedTracks.map((t) => t.id),
      favoriteTracks: selectedTracks.slice(0, TASTE_MAX_FAVORITE_TRACKS),
      updatedAtMs: Date.now(),
    };

    setTasteProfile(nextProfile);
    if (fetchedCandidates.length > 0) {
      setTailoredQuickPickTracks(fetchedCandidates);
    }
    setOpen(false);
    toastCtx?.toast({
      title: isVi
        ? "Đã cập nhật gu âm nhạc — Gợi ý phát ngay đã tự sắp xếp theo bạn"
        : "Taste saved — Quick Play is now tailored to your picks",
      tone: "positive",
    });

    // Warm fresh tailored candidates in background right away
    if (process.env.NODE_ENV !== "test") {
      void fetchDesktopTailoredCandidates(nextProfile, language)
        .then((tracks) => {
          if (tracks.length > 0) {
            useUserLibraryStore.getState().setTailoredQuickPickTracks(tracks);
          }
        })
        .catch(() => {});
    }
  };

  const displayedArtists =
    artistQuery.trim().length > 0 ? searchedArtists : curatedArtists;
  const displayedSongs =
    songQuery.trim().length > 0 ? searchedSongs : rankedSongCandidates;

  const canFinish = selectedTracks.length >= TASTE_MIN_FAVORITE_TRACKS;
  const missingTracksCount = Math.max(
    0,
    TASTE_MIN_FAVORITE_TRACKS - selectedTracks.length,
  );

  const stepsMeta: Array<{ id: StepId; label: string }> = [
    { id: 0, label: isVi ? "1. Nghệ sĩ" : "1. Artists" },
    { id: 1, label: isVi ? "2. Thể loại" : "2. Genres" },
    { id: 2, label: isVi ? "3. Bài hát (3–5)" : "3. Songs (3–5)" },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mussy-taste-modal-title"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/72 p-4 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-[780px] flex-col overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.72)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent)]/15 text-[var(--accent)]">
              <Sparkles size={19} strokeWidth={2} />
            </div>
            <div>
              <h2
                id="mussy-taste-modal-title"
                className="text-[16.5px] font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {step === 0
                  ? isVi
                    ? "Chọn nghệ sĩ yêu thích của bạn"
                    : "Choose your favorite artists"
                  : step === 1
                    ? isVi
                      ? "Bạn thường nghe thể loại nào?"
                      : "Pick genres & moods you love"
                    : isVi
                      ? "Chọn 3–5 bài hát bạn thích nhất"
                      : "Pick 3–5 favorite songs"}
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                {step === 0
                  ? isVi
                    ? "Mussy dùng lựa chọn này để tự sắp xếp Nghe nhanh và Gợi ý phát ngay — không lấy ngẫu nhiên."
                    : "Mussy uses your picks to sequence Quick Picks and Quick Play — never random."
                  : step === 1
                    ? isVi
                      ? "Chọn một hoặc nhiều thể loại để ưu tiên đúng màu nhạc của bạn."
                      : "Select one or more genres to shape your personalized queue."
                    : isVi
                      ? "Chọn từ 3 đến 5 bài tủ, ứng dụng sẽ tự pha trộn danh sách phát ngay chuẩn gu bạn."
                      : "Select 3 to 5 go-to tracks and Mussy will arrange your personalized Quick Play."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={isVi ? "Đóng" : "Close"}
            className="mussy-focus-ring flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        {/* Step Navigation Pills */}
        <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-card)]/60 px-5 py-2.5">
          {stepsMeta.map((item) => {
            const active = step === item.id;
            const completed =
              (item.id === 0 && selectedArtists.length > 0) ||
              (item.id === 1 && selectedGenreSlugs.length > 0) ||
              (item.id === 2 && selectedTracks.length >= TASTE_MIN_FAVORITE_TRACKS);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setStep(item.id);
                  setLimitHint(null);
                }}
                className={cn(
                  "mussy-focus-ring inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : completed
                      ? "border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/15"
                      : "border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                )}
              >
                {completed && !active ? <Check size={12} strokeWidth={2.5} /> : null}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Step Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {step === 0 ? (
            <>
              {/* Search artists */}
              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="search"
                  aria-label={isVi ? "Tìm nghệ sĩ yêu thích" : "Search favorite artists"}
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  placeholder={
                    isVi
                      ? "Tìm thêm nghệ sĩ bất kỳ (vd: Sơn Tùng, tlinh, Vũ., The Weeknd...)"
                      : "Search any artist (e.g. The Weeknd, Billie Eilish, Vũ....)"
                  }
                  className="mussy-focus-ring h-10 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-9 pl-9 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                {artistQuery ? (
                  <button
                    type="button"
                    aria-label={isVi ? "Xóa tìm nghệ sĩ" : "Clear artist search"}
                    onClick={() => setArtistQuery("")}
                    className="mussy-focus-ring absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>

              {/* Selected Artists Chips */}
              {selectedArtists.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedArtists.map((artist) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => toggleArtist(artist)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2.5 py-1 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/20"
                    >
                      <span>{artist.name}</span>
                      <X size={11} strokeWidth={2.2} />
                    </button>
                  ))}
                </div>
              ) : null}

              {searchingArtists ? (
                <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[var(--text-muted)]">
                  <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
                  <span>{isVi ? "Đang tìm nghệ sĩ..." : "Searching artists..."}</span>
                </div>
              ) : displayedArtists.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
                  {isVi
                    ? "Không tìm thấy nghệ sĩ khớp từ khóa — thử gõ tên khác."
                    : "No matching artists found — try another name."}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {displayedArtists.map((artist) => {
                    const selected = isArtistSelected(artist);
                    const safeAvatar = upgradeArtworkUrl(artist.avatarUrl, {
                      mode: "avatar",
                    });
                    return (
                      <button
                        key={`${artist.id}-${artist.name}`}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleArtist(artist)}
                        className={cn(
                          "mussy-focus-ring group relative flex flex-col items-center rounded-[14px] border p-3 text-center transition-[border-color,background-color,transform] duration-150 active:scale-[0.98]",
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)]/12"
                            : "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:bg-[var(--bg-raised)]",
                        )}
                      >
                        <div
                          className={cn(
                            "relative mb-2.5 h-16 w-16 overflow-hidden rounded-full border-2 bg-[var(--bg-canvas)]",
                            selected
                              ? "border-[var(--accent)]"
                              : "border-[var(--border-hairline)]",
                          )}
                        >
                          {safeAvatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={safeAvatar}
                              alt={artist.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                              <User size={24} />
                            </div>
                          )}
                        </div>
                        {selected ? (
                          <span className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm">
                            <Check size={12} strokeWidth={2.75} />
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            "w-full truncate text-[13px] font-semibold",
                            selected
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-primary)]",
                          )}
                        >
                          {artist.name}
                        </span>
                        <span className="w-full truncate text-[11px] text-[var(--text-muted)]">
                          {artist.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : step === 1 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {TASTE_GENRES.map((genre) => {
                const selected = selectedGenreSlugs.includes(genre.slug);
                return (
                  <button
                    key={genre.slug}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleGenre(genre.slug)}
                    className={cn(
                      "mussy-focus-ring relative flex h-24 flex-col justify-between overflow-hidden rounded-[14px] bg-gradient-to-br p-3.5 text-left text-white transition-[transform,box-shadow,filter] duration-150 hover:brightness-105 active:scale-[0.98]",
                      genre.gradient,
                      selected
                        ? "ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)] shadow-lg"
                        : "ring-1 ring-inset ring-white/15 opacity-92 hover:opacity-100",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold text-white/95 backdrop-blur-sm">
                        {isVi ? genre.taglineVi : genre.taglineEn}
                      </span>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                          selected
                            ? "border-white bg-white text-[#141417]"
                            : "border-white/45 bg-black/20 text-transparent",
                        )}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    </div>
                    <span className="truncate text-[15px] font-bold tracking-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]">
                      {isVi ? genre.nameVi : genre.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Song search + counter bar */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    type="search"
                    aria-label={isVi ? "Tìm bài hát bạn thích" : "Search favorite songs"}
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder={
                      isVi
                        ? "Tìm bài hát bất kỳ trên YouTube Music..."
                        : "Search any song on YouTube Music..."
                    }
                    className="mussy-focus-ring h-10 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-9 pl-9 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                  {songQuery ? (
                    <button
                      type="button"
                      aria-label={isVi ? "Xóa tìm bài hát" : "Clear song search"}
                      onClick={() => setSongQuery("")}
                      className="mussy-focus-ring absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                    >
                      <X size={13} />
                    </button>
                  ) : null}
                </div>

                <div
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border px-3.5 text-[12.5px] font-semibold tabular-nums",
                    canFinish
                      ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]",
                  )}
                >
                  <Music2 size={14} />
                  <span>
                    {selectedTracks.length} / {TASTE_MAX_FAVORITE_TRACKS}{" "}
                    {isVi ? "bài" : "songs"}
                  </span>
                </div>
              </div>

              {limitHint ? (
                <p
                  role="status"
                  className="rounded-[10px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-3 py-2 text-[12.5px] font-medium text-[var(--accent)]"
                >
                  {limitHint}
                </p>
              ) : null}

              {/* Selected Tracks Pills */}
              {selectedTracks.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedTracks.map((tr) => (
                    <button
                      key={getTrackDedupeKey(tr)}
                      type="button"
                      onClick={() => toggleTrack(tr)}
                      className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2.5 py-1 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/20"
                    >
                      <span className="truncate">{tr.title}</span>
                      <X size={11} strokeWidth={2.2} className="shrink-0" />
                    </button>
                  ))}
                </div>
              ) : null}

              {loadingCandidates && !songQuery.trim() ? (
                <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
                  <Loader2 size={13} className="animate-spin text-[var(--accent)]" />
                  <span>
                    {isVi
                      ? "Đang tìm thêm bài đúng nghệ sĩ & thể loại bạn chọn..."
                      : "Fetching fresh songs matching your artists & genres..."}
                  </span>
                </div>
              ) : null}

              {searchingSongs ? (
                <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[var(--text-muted)]">
                  <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
                  <span>{isVi ? "Đang tìm bài hát..." : "Searching songs..."}</span>
                </div>
              ) : displayedSongs.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
                  {isVi
                    ? "Không tìm thấy bài hát phù hợp — thử tìm từ khóa khác."
                    : "No songs found — try another keyword."}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {displayedSongs.map((track) => {
                    const selected = isTrackSelected(track);
                    const safeCover = upgradeArtworkUrl(track.coverUrl, {
                      mode: "thumb",
                      size: 120,
                    });
                    return (
                      <button
                        key={getTrackDedupeKey(track)}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleTrack(track)}
                        className={cn(
                          "mussy-focus-ring flex w-full items-center gap-3 rounded-[11px] border px-3 py-2 text-left transition-colors",
                          selected
                            ? "border-[var(--accent)]/60 bg-[var(--accent)]/12"
                            : "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:bg-[var(--bg-raised)]",
                        )}
                      >
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-[8px] bg-[var(--bg-canvas)]">
                          {safeCover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={safeCover}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                              <Disc3 size={18} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "truncate text-[13.5px] font-medium",
                              selected
                                ? "text-[var(--accent)]"
                                : "text-[var(--text-primary)]",
                            )}
                          >
                            {track.title}
                          </p>
                          <p className="truncate text-[12px] text-[var(--text-secondary)]">
                            {track.artistName}
                          </p>
                        </div>
                        <span className="font-mono-time hidden text-[11.5px] text-[var(--text-muted)] sm:inline">
                          {track.durationSec > 0
                            ? formatDuration(track.durationSec)
                            : "--:--"}
                        </span>
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                            selected
                              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-transparent",
                          )}
                        >
                          <Check size={13} strokeWidth={2.75} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/70 px-5 py-3.5">
          {step === 0 ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mussy-focus-ring rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              {isVi ? "Để sau" : "Later"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStep((prev) => (prev === 2 ? 1 : 0));
                setLimitHint(null);
              }}
              className="mussy-focus-ring inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-raised)]"
            >
              <ArrowLeft size={14} />
              <span>{isVi ? "Quay lại" : "Back"}</span>
            </button>
          )}

          <div className="flex items-center gap-3">
            <span className="hidden text-[12px] text-[var(--text-muted)] sm:inline">
              {isVi
                ? `${selectedArtists.length} nghệ sĩ · ${selectedGenreSlugs.length} thể loại · ${selectedTracks.length}/5 bài`
                : `${selectedArtists.length} artists · ${selectedGenreSlugs.length} genres · ${selectedTracks.length}/5 songs`}
            </span>

            {step < 2 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev === 0 ? 1 : 2))}
                className="mussy-focus-ring inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-ink)] transition-opacity hover:opacity-90"
              >
                <span>{isVi ? "Tiếp tục" : "Continue"}</span>
                <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canFinish}
                onClick={handleSave}
                className={cn(
                  "mussy-focus-ring inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-semibold transition-opacity",
                  canFinish
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90"
                    : "cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-muted)]",
                )}
              >
                <Sparkles size={14} />
                <span>
                  {canFinish
                    ? isVi
                      ? "Hoàn tất & sắp xếp gợi ý"
                      : "Save & personalize picks"
                    : isVi
                      ? `Chọn thêm ${missingTracksCount} bài`
                      : `Pick ${missingTracksCount} more`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
