"use client";

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import {
  Clock,
  Disc3,
  FolderOpen,
  FolderPlus,
  Heart,
  LayoutGrid,
  Library,
  Link2,
  List,
  ListMusic,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  formatPlaylistTotalDuration,
  PlaylistArtwork,
} from "@/components/catalog/PlaylistArtwork";
import {
  LocalPlaylistDetailView,
  YtmPlaylistDetailView,
} from "@/components/catalog/PlaylistDetailView";
import { TrackCard } from "@/components/catalog/TrackCard";
import { TrackRow } from "@/components/catalog/TrackRow";
import { CollapsiblePanel } from "@/components/settings/SettingsSectionPrimitives";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import {
  isTauriRuntime,
  localAudioItemToPlayerTrack,
  pickLocalMusicFolder,
  scanLocalMusicFolder,
} from "@/lib/desktop/tauri-bridge";
import { Link, useRouter, useSearchParams } from "@/lib/router";
import { buildAlbumHref } from "@/lib/utils/album-route";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import {
  useUserLibraryStore,
  type LocalPlaylist,
} from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import type { PlayerTrack } from "@/types/player";

type PrimaryLibraryTab = "all" | "playlists" | "tracks" | "albums" | "artists";
type TrackSubSource = "all" | "liked" | "imported" | "local" | "recent";

function resolveTabFromParam(rawParam: string | null): {
  tab: PrimaryLibraryTab;
  subSource: TrackSubSource;
} {
  if (rawParam === "playlists") {
    return { tab: "playlists", subSource: "all" };
  }
  if (rawParam === "albums") {
    return { tab: "albums", subSource: "all" };
  }
  if (rawParam === "artists") {
    return { tab: "artists", subSource: "all" };
  }
  if (rawParam === "local") {
    return { tab: "tracks", subSource: "local" };
  }
  if (rawParam === "imported" || rawParam === "added") {
    return { tab: "tracks", subSource: "imported" };
  }
  if (rawParam === "liked") {
    return { tab: "tracks", subSource: "liked" };
  }
  if (rawParam === "recent") {
    return { tab: "tracks", subSource: "recent" };
  }
  if (rawParam === "tracks") {
    return { tab: "tracks", subSource: "all" };
  }
  return { tab: "all", subSource: "all" };
}

export function LibraryView() {
  const { language, t } = useTranslation();
  const isVi = language !== "en";
  const router = useRouter();
  const searchParams = useSearchParams();
  const toastCtx = useOptionalToast();

  const rawTabParam = searchParams?.get("tab") ?? null;
  const rawPlaylistParam = searchParams?.get("playlist") ?? null;
  const rawYtmPlaylistParam = searchParams?.get("ytmPlaylist") ?? null;
  const rawCreateParam = searchParams?.get("create") ?? null;

  const urlSelection = useMemo(
    () => resolveTabFromParam(rawTabParam),
    [rawTabParam],
  );

  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const localFolders = useUserLibraryStore((s) => s.localFolders);
  const localTracks = useUserLibraryStore((s) => s.localTracks);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const playlists = useUserLibraryStore((s) => s.playlists);
  const savedAlbums = useUserLibraryStore((s) => s.savedAlbums);
  const followedArtists = useUserLibraryStore((s) => s.followedArtists);
  const toggleFollowArtist = useUserLibraryStore((s) => s.toggleFollowArtist);
  const removeSavedAlbum = useUserLibraryStore((s) => s.removeSavedAlbum);
  const createPlaylist = useUserLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useUserLibraryStore((s) => s.deletePlaylist);
  const removeImportedTrack = useUserLibraryStore((s) => s.removeImportedTrack);
  const addLocalFolderTracks = useUserLibraryStore((s) => s.addLocalFolderTracks);
  const removeLocalFolder = useUserLibraryStore((s) => s.removeLocalFolder);

  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmPlaylists = useYtMusicStore((s) => s.playlists);
  const ytmSyncing = useYtMusicStore((s) => s.syncing);
  const syncAll = useYtMusicStore((s) => s.syncAll);
  const openLogin = useYtMusicStore((s) => s.openLogin);

  const [scanningFolder, setScanningFolder] = useState(false);

  const [tabOverride, setTabOverride] = useState<{
    urlKey: string;
    tab: PrimaryLibraryTab;
    subSource: TrackSubSource;
  } | null>(null);
  const urlKey = `${rawTabParam ?? ""}:${rawCreateParam ?? ""}`;

  const tab: PrimaryLibraryTab =
    tabOverride && tabOverride.urlKey === urlKey
      ? tabOverride.tab
      : urlSelection.tab;
  const subSource: TrackSubSource =
    tabOverride && tabOverride.urlKey === urlKey
      ? tabOverride.subSource
      : urlSelection.subSource;

  const setViewState = (
    nextTab: PrimaryLibraryTab,
    nextSubSource: TrackSubSource = "all",
  ) => {
    setTabOverride({ urlKey, tab: nextTab, subSource: nextSubSource });
  };

  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<"recent" | "title">("recent");
  const [filterText, setFilterText] = useState("");
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [creatingOverride, setCreatingOverride] = useState<{
    forCreateParam: string | null;
    open: boolean;
  } | null>(null);
  const creatingPlaylist =
    creatingOverride && creatingOverride.forCreateParam === rawCreateParam
      ? creatingOverride.open
      : rawCreateParam === "1";
  const setCreatingPlaylist = (next: boolean | ((prev: boolean) => boolean)) => {
    setCreatingOverride((prev) => {
      const currentOpen =
        prev && prev.forCreateParam === rawCreateParam
          ? prev.open
          : rawCreateParam === "1";
      const resolved = typeof next === "function" ? next(currentOpen) : next;
      return { forCreateParam: rawCreateParam, open: resolved };
    });
  };

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const allLibraryTracks = useMemo(() => {
    const out: PlayerTrack[] = [];
    const seen = new Set<string>();
    for (const tr of [
      ...localTracks,
      ...importedTracks,
      ...likedTracks,
      ...recentlyPlayed,
    ]) {
      if (seen.has(tr.id)) continue;
      seen.add(tr.id);
      out.push(tr);
    }
    return out;
  }, [importedTracks, likedTracks, localTracks, recentlyPlayed]);

  const selectedLocalPlaylist = useMemo(
    () =>
      rawPlaylistParam
        ? playlists.find((pl) => pl.id === rawPlaylistParam) ?? null
        : null,
    [playlists, rawPlaylistParam],
  );

  const selectedYtmPlaylist = useMemo(
    () =>
      rawYtmPlaylistParam
        ? ytmPlaylists.find((pl) => pl.playlistId === rawYtmPlaylistParam) ?? null
        : null,
    [rawYtmPlaylistParam, ytmPlaylists],
  );

  const handleBackFromDetail = () => {
    setViewState("playlists", "all");
    router.push("/library?tab=playlists");
  };

  const handleCreatePlaylist = (e: FormEvent) => {
    e.preventDefault();
    const clean = newPlaylistTitle.trim();
    if (!clean) return;
    const created = createPlaylist(clean, newPlaylistDesc);
    setNewPlaylistTitle("");
    setNewPlaylistDesc("");
    setCreatingPlaylist(false);
    toastCtx?.toast({
      title: isVi
        ? `Đã tạo danh sách phát "${created.title}"`
        : `Created playlist "${created.title}"`,
      tone: "positive",
    });
    if (rawCreateParam === "1") {
      router.push(`/library?playlist=${encodeURIComponent(created.id)}`);
    } else {
      setViewState("playlists", "all");
    }
  };

  const handlePickLocalFolder = async () => {
    if (!isTauriRuntime()) return;
    const folder = await pickLocalMusicFolder();
    if (!folder) return;
    setScanningFolder(true);
    try {
      const scanned = await scanLocalMusicFolder(folder);
      addLocalFolderTracks(folder, scanned.map(localAudioItemToPlayerTrack));
      setViewState("tracks", "local");
    } finally {
      setScanningFolder(false);
    }
  };

  const handleRescanLocalFolder = async (folder: string) => {
    if (!isTauriRuntime()) return;
    setScanningFolder(true);
    try {
      const scanned = await scanLocalMusicFolder(folder);
      addLocalFolderTracks(folder, scanned.map(localAudioItemToPlayerTrack));
    } finally {
      setScanningFolder(false);
    }
  };

  const rawTracks = useMemo(() => {
    if (tab === "all") return allLibraryTracks;
    if (subSource === "local") return localTracks;
    if (subSource === "imported") return importedTracks;
    if (subSource === "liked") return likedTracks;
    if (subSource === "recent") return recentlyPlayed;
    return allLibraryTracks;
  }, [
    allLibraryTracks,
    importedTracks,
    likedTracks,
    localTracks,
    recentlyPlayed,
    subSource,
    tab,
  ]);

  const lowerFilter = filterText.trim().toLowerCase();
  const filteredTracks = useMemo(
    () =>
      lowerFilter
        ? rawTracks.filter(
            (tr) =>
              tr.title.toLowerCase().includes(lowerFilter) ||
              tr.artistName.toLowerCase().includes(lowerFilter) ||
              (tr.albumTitle?.toLowerCase().includes(lowerFilter) ?? false),
          )
        : rawTracks,
    [lowerFilter, rawTracks],
  );

  const sortedTracks = useMemo(
    () =>
      sortBy === "title"
        ? [...filteredTracks].sort((a, b) => a.title.localeCompare(b.title))
        : filteredTracks,
    [filteredTracks, sortBy],
  );

  const handlePlayCollection = (list: PlayerTrack[], shuffleMode = false) => {
    const first = list[0];
    if (!first) return;
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    const startIdx = shuffleMode ? Math.floor(Math.random() * list.length) : 0;
    playTrack(list[startIdx] ?? first, list, startIdx);
  };

  if (selectedLocalPlaylist) {
    return (
      <LocalPlaylistDetailView
        playlist={selectedLocalPlaylist}
        onBack={handleBackFromDetail}
      />
    );
  }

  if (selectedYtmPlaylist) {
    return (
      <YtmPlaylistDetailView
        ytmPlaylist={selectedYtmPlaylist}
        onBack={handleBackFromDetail}
        onSavedLocalPlaylist={(id) =>
          router.push(`/library?playlist=${encodeURIComponent(id)}`)
        }
      />
    );
  }

  const totalPlaylists = playlists.length + ytmPlaylists.length;
  const totalDurationLabel = formatPlaylistTotalDuration(sortedTracks, isVi);

  const renderLocalPlaylistCard = (pl: LocalPlaylist, idx: number) => {
    const durationLabel = formatPlaylistTotalDuration(pl.tracks, isVi);
    const playlistHref = `/library?playlist=${encodeURIComponent(pl.id)}`;
    return (
      <div
        key={pl.id}
        style={{ "--stagger-i": Math.min(idx, 10) } as CSSProperties}
        className="animate-stagger-item mussy-frame group relative flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-[background-color,border-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)]"
      >
        <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-md">
          <Link
            href={playlistHref}
            aria-label={pl.title}
            className="mussy-focus-ring block h-full w-full transition-transform duration-200 group-hover:scale-[1.03]"
          >
            <PlaylistArtwork tracks={pl.tracks} title={pl.title} size="card" />
          </Link>

          {pl.tracks.length > 0 ? (
            <button
              type="button"
              aria-label={`${t.play} ${pl.title}`}
              onClick={(e) => {
                e.stopPropagation();
                handlePlayCollection(pl.tracks, false);
              }}
              className="mussy-focus-ring absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] opacity-0 shadow-lg transition-[transform,opacity] duration-200 group-hover:translate-y-0 group-hover:opacity-100"
            >
              <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-start justify-between gap-2">
          <Link
            href={playlistHref}
            className="mussy-focus-ring min-w-0 flex-1 rounded-[4px]"
          >
            <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)] group-hover:underline">
              {pl.title}
            </p>
            <p className="font-mono-time truncate text-[12px] text-[var(--text-muted)]">
              {pl.tracks.length}{" "}
              {isVi
                ? t.songsFullUnit
                : pl.tracks.length === 1
                  ? "track"
                  : "tracks"}
              {durationLabel ? ` · ${durationLabel}` : ""}
            </p>
          </Link>

          <button
            type="button"
            aria-label={`Delete playlist ${pl.title}`}
            onClick={() => deletePlaylist(pl.id)}
            className="mussy-focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] hover:text-[var(--status-negative)]"
          >
            <Trash2 size={13} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    );
  };

  const renderTrackCollectionToolbar = (showActions = true) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {showActions ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={sortedTracks.length === 0}
            onClick={() => handlePlayCollection(sortedTracks, false)}
          >
            <Play size={13} strokeWidth={1.75} fill="currentColor" />
            <span>{t.playAll}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={sortedTracks.length === 0}
            onClick={() => handlePlayCollection(sortedTracks, true)}
          >
            <Shuffle size={13} strokeWidth={1.75} />
            <span>{t.shuffle}</span>
          </Button>
          {totalDurationLabel ? (
            <span className="font-mono-time pl-1 text-[12px] text-[var(--text-muted)]">
              {sortedTracks.length} {isVi ? t.songsCountLabel : "tracks"} ·{" "}
              {totalDurationLabel}
            </span>
          ) : null}
        </div>
      ) : (
        <div />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search
            size={13}
            strokeWidth={1.5}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            aria-label="Filter library"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={t.filterPlaceholder}
            className="mussy-focus-ring h-8 w-44 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-2 pl-7 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        <button
          type="button"
          onClick={() =>
            setSortBy((prev) => (prev === "recent" ? "title" : "recent"))
          }
          className="mussy-focus-ring h-8 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {t.sortPrefix}: {sortBy === "recent" ? t.sortRecent : t.sortName}
        </button>

        <div className="flex items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5">
          <button
            type="button"
            aria-label="List view"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-[6px]",
              viewMode === "list"
                ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)]",
            )}
          >
            <List size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            className={cn(
              "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-[6px]",
              viewMode === "grid"
                ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)]",
            )}
          >
            <LayoutGrid size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );

  const renderTrackListOrEmpty = (showImportedDelete: boolean) => {
    if (sortedTracks.length === 0) {
      if (tab === "tracks" && subSource === "local") {
        return (
          <StateCard
            icon={FolderOpen}
            title={
              isVi ? "Chưa có nhạc trong máy" : "No local folders scanned"
            }
            description={
              isTauriRuntime()
                ? isVi
                  ? "Chọn thư mục chứa file MP3, FLAC, WAV hoặc M4A trên máy tính để nghe offline."
                  : "Choose a local folder with MP3, FLAC, WAV, or M4A audio files for offline playback."
                : isVi
                  ? "Quét thư mục nhạc offline khả dụng trong ứng dụng Windows Mussy."
                  : "Local folder scanning is available in the Mussy desktop app."
            }
            actionLabel={
              isTauriRuntime()
                ? isVi
                  ? "Thêm thư mục nhạc"
                  : "Add local folder"
                : undefined
            }
            onAction={
              isTauriRuntime() ? () => void handlePickLocalFolder() : undefined
            }
          />
        );
      }

      if (tab === "tracks" && subSource === "imported") {
        return (
          <StateCard
            icon={Link2}
            title={t.noAddedLinksYet}
            description={t.libraryEmptyDesc}
            actionLabel={t.addFromLink}
            onAction={() => router.push("/import")}
          />
        );
      }

      if (lowerFilter) {
        return (
          <StateCard
            icon={Search}
            title={
              isVi
                ? `Không tìm thấy bài khớp "${filterText.trim()}"`
                : `No tracks match "${filterText.trim()}"`
            }
            description={
              isVi
                ? "Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ bài hát."
                : "Try another keyword or clear the filter."
            }
            actionLabel={isVi ? "Xóa bộ lọc" : "Clear filter"}
            onAction={() => setFilterText("")}
          />
        );
      }

      return (
        <StateCard
          icon={Library}
          title={t.libraryEmpty}
          description={t.libraryEmptyDesc}
          actionLabel={t.searchTracks}
          onAction={() => router.push("/search")}
        />
      );
    }

    if (viewMode === "grid") {
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {sortedTracks.map((track, idx) => (
            <TrackCard
              key={track.id}
              track={track}
              queue={sortedTracks}
              index={idx}
              className="w-full sm:w-full"
            />
          ))}
        </div>
      );
    }

    return (
      <div className="mussy-frame rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
        {sortedTracks.map((track, idx) => (
          <div key={track.id} className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <TrackRow track={track} queue={sortedTracks} index={idx} />
            </div>
            {showImportedDelete ? (
              <button
                type="button"
                aria-label={`Delete imported track ${track.title}`}
                onClick={() => removeImportedTrack(track.id)}
                className="mussy-focus-ring mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--status-negative)]"
              >
                <Trash2 size={14} strokeWidth={1.5} />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <header className="mussy-frame flex flex-wrap items-end justify-between gap-4 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="space-y-1.5">
          <h1 className="text-[28px] font-bold tracking-[-0.025em] text-[var(--text-primary)]">
            {t.libraryTitle}
          </h1>
          <p className="text-[13.5px] text-[var(--text-secondary)]">
            {t.librarySubtitle}
          </p>
          <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
            {allLibraryTracks.length} {isVi ? t.songsCountLabel : "tracks"} ·{" "}
            {totalPlaylists}{" "}
            {isVi ? "danh sách phát" : "playlists"} · {savedAlbums.length} album ·{" "}
            {followedArtists.length} {isVi ? "nghệ sĩ" : "artists"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setCreatingPlaylist((prev) => !prev)}
          >
            <Plus size={14} strokeWidth={1.75} />
            <span>{t.newPlaylist}</span>
          </Button>
          <Link
            href="/import"
            className="mussy-focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
          >
            <Link2 size={14} strokeWidth={1.5} className="text-[var(--accent)]" />
            <span>{t.addFromLink}</span>
          </Link>
          {isTauriRuntime() ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={scanningFolder}
              onClick={() => void handlePickLocalFolder()}
            >
              <FolderPlus size={14} strokeWidth={1.6} />
              <span>
                {scanningFolder
                  ? isVi
                    ? "Đang quét..."
                    : "Scanning..."
                  : isVi
                    ? "Thêm thư mục nhạc"
                    : "Add local folder"}
              </span>
            </Button>
          ) : null}
          {isTauriRuntime() && ytmStatus === "authenticated" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={ytmSyncing}
              onClick={() => void syncAll()}
            >
              <RefreshCw
                size={13}
                className={ytmSyncing ? "animate-spin" : undefined}
              />
              <span>{isVi ? "Đồng bộ YT Music" : "Sync YT Music"}</span>
            </Button>
          ) : null}
        </div>
      </header>

      {/* Inline Create Playlist Drawer */}
      <CollapsiblePanel open={creatingPlaylist}>
        <form
          onSubmit={handleCreatePlaylist}
          className="mussy-frame space-y-3 rounded-[16px] border border-[var(--accent)]/35 bg-[var(--bg-card)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t.createPlaylist}
            </p>
            <button
              type="button"
              aria-label={t.cancel}
              onClick={() => setCreatingPlaylist(false)}
              className="mussy-focus-ring rounded-[6px] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X size={14} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              autoFocus={creatingPlaylist}
              aria-label="Playlist name"
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              placeholder={t.playlistNamePlaceholder}
              className="mussy-focus-ring h-9 min-w-[200px] flex-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-primary)]"
            />
            <input
              type="text"
              aria-label={isVi ? "Mô tả danh sách phát" : "Playlist description"}
              value={newPlaylistDesc}
              onChange={(e) => setNewPlaylistDesc(e.target.value)}
              placeholder={
                isVi ? "Mô tả ngắn (không bắt buộc)..." : "Short note (optional)..."
              }
              className="mussy-focus-ring h-9 min-w-[180px] flex-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-secondary)]"
            />
            <Button type="submit" variant="accent" size="sm">
              {t.create}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCreatingPlaylist(false)}
            >
              {t.cancel}
            </Button>
          </div>
        </form>
      </CollapsiblePanel>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            {
              id: "all" as const,
              label: isVi ? "Tổng quan" : "Overview",
            },
            {
              id: "playlists" as const,
              label: `${t.tabPlaylists} (${totalPlaylists})`,
            },
            {
              id: "tracks" as const,
              label: `${t.songs} (${allLibraryTracks.length})`,
            },
            {
              id: "albums" as const,
              label: `${t.tabAlbums} (${savedAlbums.length})`,
            },
            {
              id: "artists" as const,
              label: `${t.tabArtists} (${followedArtists.length})`,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setViewState(item.id, "all")}
              className={cn(
                "mussy-focus-ring rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ease-[var(--ease-mussy)]",
                active
                  ? "border-[var(--cta-primary-bg)] bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div key={`${tab}-${subSource}`} className="animate-tab-enter space-y-8">
        {tab === "all" ? (
          /* OVERVIEW HUB */
          <>
            {/* Quick Collection Shortcuts */}
            <section
              aria-label={isVi ? "Truy cập nhanh bộ sưu tập" : "Quick collections"}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="mussy-frame group flex items-center justify-between gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 transition-colors hover:bg-[var(--bg-raised)]">
                <Link
                  href="/liked"
                  className="mussy-focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-[8px]"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#ff6b3d] to-[#e04825] text-white shadow-sm">
                    <Heart size={18} fill="currentColor" strokeWidth={0} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {t.likedSongs}
                    </p>
                    <p className="font-mono-time text-[11.5px] text-[var(--text-muted)]">
                      {likedTracks.length} {isVi ? t.songsCountLabel : "tracks"}
                    </p>
                  </div>
                </Link>
                {likedTracks.length > 0 ? (
                  <button
                    type="button"
                    aria-label={`${t.play} ${t.likedSongs}`}
                    onClick={() => handlePlayCollection(likedTracks, false)}
                    className="mussy-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] opacity-90 transition-opacity hover:opacity-100"
                  >
                    <Play size={13} fill="currentColor" strokeWidth={0} className="ml-0.5" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setViewState("tracks", "local")}
                className="mussy-focus-ring mussy-frame flex items-center gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-left transition-colors hover:bg-[var(--bg-raised)]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--accent)]">
                  <FolderOpen size={18} strokeWidth={1.6} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {isVi ? "Nhạc trong máy" : "Local Music"}
                  </p>
                  <p className="font-mono-time truncate text-[11.5px] text-[var(--text-muted)]">
                    {localTracks.length} {isVi ? t.songsCountLabel : "tracks"} ·{" "}
                    {localFolders.length} {isVi ? "thư mục" : "folders"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setViewState("tracks", "imported")}
                className="mussy-focus-ring mussy-frame flex items-center gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-left transition-colors hover:bg-[var(--bg-raised)]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--accent)]">
                  <Link2 size={18} strokeWidth={1.6} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {t.tabAddedLinks}
                  </p>
                  <p className="font-mono-time text-[11.5px] text-[var(--text-muted)]">
                    {importedTracks.length} {isVi ? t.songsCountLabel : "tracks"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setViewState("tracks", "recent")}
                className="mussy-focus-ring mussy-frame flex items-center gap-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-left transition-colors hover:bg-[var(--bg-raised)]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)]">
                  <Clock size={18} strokeWidth={1.6} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {t.tabRecent}
                  </p>
                  <p className="font-mono-time text-[11.5px] text-[var(--text-muted)]">
                    {recentlyPlayed.length} {isVi ? t.songsCountLabel : "tracks"}
                  </p>
                </div>
              </button>
            </section>

            {/* Playlists Shelf inside Overview */}
            <section aria-label={t.playlists} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                    {t.playlists} ({totalPlaylists})
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingPlaylist(true)}
                    className="mussy-focus-ring inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                  >
                    <Plus size={13} className="text-[var(--accent)]" />
                    <span>{t.createPlaylist}</span>
                  </button>
                  {totalPlaylists > 0 ? (
                    <button
                      type="button"
                      onClick={() => setViewState("playlists", "all")}
                      className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                    >
                      {t.showAll}
                    </button>
                  ) : null}
                </div>
              </div>

              {playlists.length === 0 && ytmPlaylists.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setCreatingPlaylist(true)}
                  className="mussy-focus-ring flex w-full items-center justify-between gap-4 rounded-[16px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/60 p-4 text-left transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--bg-card)]"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent)]/15 text-[var(--accent)]">
                      <Plus size={20} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {isVi
                          ? "Tạo danh sách phát đầu tiên của bạn"
                          : "Create your first playlist"}
                      </p>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        {t.noPlaylistsYetDesc}
                      </p>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {playlists.slice(0, 5).map((pl, idx) => renderLocalPlaylistCard(pl, idx))}
                  {ytmPlaylists.slice(0, Math.max(0, 5 - playlists.length)).map((pl) => (
                    <Link
                      key={pl.playlistId}
                      href={`/library?ytmPlaylist=${encodeURIComponent(pl.playlistId)}`}
                      className="mussy-focus-ring mussy-frame group flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-[background-color,transform] duration-[var(--duration-quick)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-md">
                        <PlaylistArtwork
                          tracks={[]}
                          title={pl.title}
                          fallbackCoverUrl={pl.coverUrl}
                          size="card"
                        />
                        <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                          YTM
                        </span>
                      </div>
                      <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)] group-hover:underline">
                        {pl.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {pl.subtitle || "YouTube Music"}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Saved Albums Highlight (when user has albums) */}
            {savedAlbums.length > 0 ? (
              <section aria-label={t.tabAlbums} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                    {t.tabAlbums} ({savedAlbums.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setViewState("albums", "all")}
                    className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                  >
                    {t.showAll}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {savedAlbums.slice(0, 5).map((album) => {
                    const safeCover = upgradeArtworkUrl(album.coverUrl, {
                      mode: "thumb",
                      size: 360,
                    });
                    const albumHref = buildAlbumHref({
                      id: album.id,
                      browseId: album.browseId,
                      playlistId: album.playlistId,
                      title: album.title,
                      artistName: album.artistName,
                      artistId: album.artistId,
                      coverUrl: album.coverUrl,
                      year: album.year,
                      type: album.type,
                      tracks: album.tracks,
                    });
                    return (
                      <Link
                        key={album.id}
                        href={albumHref}
                        className="mussy-focus-ring mussy-frame group flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-colors hover:bg-[var(--bg-raised)]"
                      >
                        <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] bg-[var(--bg-canvas)] shadow-md">
                          {safeCover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={safeCover}
                              alt={album.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                              <Disc3 size={32} />
                            </div>
                          )}
                        </div>
                        <p className="truncate text-[14px] font-semibold text-[var(--text-primary)] group-hover:underline">
                          {album.title}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {album.artistName}
                          {album.year ? ` · ${album.year}` : ""}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Unified Library Tracks */}
            <section aria-label={t.tabAllTracks} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                  {t.tabAllTracks} ({allLibraryTracks.length})
                </h2>
              </div>
              {renderTrackCollectionToolbar(true)}
              {renderTrackListOrEmpty(false)}
            </section>
          </>
        ) : tab === "playlists" ? (
          /* DEDICATED PLAYLISTS TAB */
          <div className="space-y-8">
            <section aria-label={t.playlists} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[19px] font-bold text-[var(--text-primary)]">
                  {isVi ? "Danh sách phát của bạn" : "Your playlists"} (
                  {playlists.length})
                </h2>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setCreatingPlaylist(true)}
                >
                  <Plus size={14} />
                  <span>{t.createPlaylist}</span>
                </Button>
              </div>

              {playlists.length === 0 ? (
                <StateCard
                  icon={ListMusic}
                  title={t.noPlaylistsYet}
                  description={t.noPlaylistsYetDesc}
                  actionLabel={t.createPlaylist}
                  onAction={() => setCreatingPlaylist(true)}
                />
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {playlists.map((pl, idx) => renderLocalPlaylistCard(pl, idx))}
                </div>
              )}
            </section>

            {ytmPlaylists.length > 0 ? (
              <section aria-label="YouTube Music Playlists" className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[19px] font-bold text-[var(--text-primary)]">
                    {isVi ? "Đồng bộ từ YouTube Music" : "Synced from YouTube Music"} (
                    {ytmPlaylists.length})
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {ytmPlaylists.map((pl) => (
                    <Link
                      key={pl.playlistId}
                      href={`/library?ytmPlaylist=${encodeURIComponent(pl.playlistId)}`}
                      className="mussy-focus-ring mussy-frame group flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-[background-color,transform] duration-[var(--duration-quick)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)]"
                    >
                      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-md">
                        <PlaylistArtwork
                          tracks={[]}
                          title={pl.title}
                          fallbackCoverUrl={pl.coverUrl}
                          size="card"
                        />
                        <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                          YTM
                        </span>
                      </div>
                      <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)] group-hover:underline">
                        {pl.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {pl.trackCount
                          ? `${pl.trackCount} ${isVi ? t.songsCountLabel : "tracks"}`
                          : pl.subtitle || "YouTube Music"}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            ) : isTauriRuntime() && ytmStatus !== "authenticated" ? (
              <StateCard
                icon={RefreshCw}
                title={
                  isVi
                    ? "Đồng bộ danh sách phát từ YouTube Music"
                    : "Sync your YouTube Music playlists"
                }
                description={
                  isVi
                    ? "Đăng nhập tài khoản YouTube Music để hiển thị các playlist và bài hát đã thích từ tài khoản của bạn ngay trong Thư viện."
                    : "Sign in to YouTube Music to bring your cloud playlists and liked songs directly into your Library."
                }
                actionLabel={isVi ? "Đăng nhập YouTube Music" : "Connect YouTube Music"}
                onAction={() => void openLogin()}
              />
            ) : null}
          </div>
        ) : tab === "tracks" ? (
          /* TRACKS TAB WITH SOURCE SUB-FILTERS */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: "all" as const,
                    label: `${t.tabAllTracks} (${allLibraryTracks.length})`,
                  },
                  {
                    id: "liked" as const,
                    label: `${t.tabLiked} (${likedTracks.length})`,
                  },
                  {
                    id: "imported" as const,
                    label: `${t.tabAddedLinks} (${importedTracks.length})`,
                  },
                  {
                    id: "local" as const,
                    label: isVi
                      ? `Nhạc trong máy (${localTracks.length})`
                      : `Local (${localTracks.length})`,
                  },
                  {
                    id: "recent" as const,
                    label: `${t.tabRecent} (${recentlyPlayed.length})`,
                  },
                ] as const
              ).map((chip) => {
                const active = subSource === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewState("tracks", chip.id)}
                    className={cn(
                      "mussy-focus-ring rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {subSource === "local" && localFolders.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
                <span className="text-[11.5px] font-medium text-[var(--text-muted)]">
                  {isVi ? "Thư mục đang theo dõi:" : "Watched folders:"}
                </span>
                {localFolders.map((folder) => {
                  const folderName =
                    folder.split(/[\\/]/).filter(Boolean).pop() ?? folder;
                  return (
                    <div
                      key={folder}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 py-1 text-[12px] text-[var(--text-primary)]"
                    >
                      <FolderOpen size={12} className="text-[var(--accent)]" />
                      <span title={folder} className="max-w-[180px] truncate">
                        {folderName}
                      </span>
                      <button
                        type="button"
                        title={isVi ? "Quét lại thư mục" : "Rescan folder"}
                        disabled={scanningFolder}
                        onClick={() => void handleRescanLocalFolder(folder)}
                        className="ml-0.5 rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <RefreshCw
                          size={11}
                          className={scanningFolder ? "animate-spin" : undefined}
                        />
                      </button>
                      <button
                        type="button"
                        title={isVi ? "Gỡ thư mục" : "Remove folder"}
                        onClick={() => removeLocalFolder(folder)}
                        className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--status-negative)]"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {renderTrackCollectionToolbar(true)}
            {renderTrackListOrEmpty(subSource === "imported")}
          </div>
        ) : tab === "albums" ? (
          /* SAVED ALBUMS TAB */
          savedAlbums.length === 0 ? (
            <StateCard
              icon={Disc3}
              title={t.noSavedAlbumsYet}
              description={t.noSavedAlbumsDesc}
              actionLabel={t.search}
              onAction={() => router.push("/search")}
            />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {savedAlbums.map((album) => {
                const safeCover = upgradeArtworkUrl(album.coverUrl, {
                  mode: "thumb",
                  size: 400,
                });
                const albumHref = buildAlbumHref({
                  id: album.id,
                  browseId: album.browseId,
                  playlistId: album.playlistId,
                  title: album.title,
                  artistName: album.artistName,
                  artistId: album.artistId,
                  coverUrl: album.coverUrl,
                  year: album.year,
                  type: album.type,
                  tracks: album.tracks,
                });
                return (
                  <div
                    key={album.id}
                    className="group relative flex flex-col rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-colors duration-150 hover:bg-[var(--bg-raised)]"
                  >
                    <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[12px] bg-[var(--bg-canvas)] shadow-md">
                      <Link
                        href={albumHref}
                        aria-label={album.title}
                        className="mussy-focus-ring block h-full w-full"
                      >
                        {safeCover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={safeCover}
                            alt={album.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                            <Disc3 size={36} />
                          </div>
                        )}
                      </Link>
                      {album.tracks.length > 0 ? (
                        <button
                          type="button"
                          aria-label={`Play ${album.title}`}
                          onClick={() => playTrack(album.tracks[0]!, album.tracks, 0)}
                          className="absolute right-2.5 bottom-2.5 flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] opacity-0 shadow-lg transition-[transform,opacity] duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                        >
                          <Play
                            size={16}
                            fill="currentColor"
                            strokeWidth={0}
                            className="ml-0.5"
                          />
                        </button>
                      ) : null}
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={albumHref}
                        className="mussy-focus-ring min-w-0 flex-1 rounded-[4px]"
                      >
                        <p className="truncate text-[14px] font-semibold text-[var(--text-primary)] group-hover:underline">
                          {album.title}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-secondary)]">
                          {album.artistName}
                        </p>
                        <p className="font-mono-time truncate text-[11.5px] text-[var(--text-muted)]">
                          {album.tracks.length} {isVi ? t.songsFullUnit : "tracks"}
                          {album.year ? ` · ${album.year}` : ""}
                        </p>
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove saved album ${album.title}`}
                        onClick={() => removeSavedAlbum(album.id)}
                        className="mussy-focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] hover:text-[var(--status-negative)]"
                      >
                        <Trash2 size={13} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : /* FOLLOWED ARTISTS TAB */
        followedArtists.length === 0 ? (
          <StateCard
            icon={User}
            title={t.noFollowedArtists}
            description={t.noFollowedArtistsDesc}
            actionLabel={t.explore}
            onAction={() => router.push("/explore")}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {followedArtists.map((artistName) => (
              <div
                key={artistName}
                className="group mussy-frame flex flex-col items-center justify-between rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 text-center transition-[background-color,border-color,box-shadow,transform] duration-200 hover:border-[var(--accent)] hover:shadow-lg"
              >
                <Link
                  href={`/artist/${encodeURIComponent(artistName)}`}
                  className="flex w-full flex-col items-center gap-3"
                >
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-gradient-to-br from-amber-500/20 to-orange-600/30 text-2xl font-bold text-[var(--accent)] shadow-md transition-transform group-hover:scale-105">
                    {artistName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="w-full min-w-0">
                    <p className="truncate text-[15px] font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                      {artistName}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      {t.followedArtistBadge}
                    </p>
                  </div>
                </Link>
                <div className="mt-4 flex w-full items-center justify-center gap-2">
                  <Link
                    href={`/artist/${encodeURIComponent(artistName)}`}
                    className="rounded-[8px] bg-[var(--bg-raised)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent)] hover:text-black"
                  >
                    {t.viewPage}
                  </Link>
                  <button
                    type="button"
                    title={t.unfollow}
                    aria-label={`${t.unfollow} ${artistName}`}
                    onClick={() => toggleFollowArtist(artistName)}
                    className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--status-negative)]"
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
