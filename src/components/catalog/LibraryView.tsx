"use client";

import { Link } from "@/lib/router";
import { useSearchParams } from "@/lib/router";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import {
  Disc3,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Library,
  Link2,
  List,
  ListMusic,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { TrackCard } from "@/components/catalog/TrackCard";
import { TrackRow } from "@/components/catalog/TrackRow";
import { CollapsiblePanel } from "@/components/settings/SettingsSectionPrimitives";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import {
  isTauriRuntime,
  localAudioItemToPlayerTrack,
  pickLocalMusicFolder,
  scanLocalMusicFolder,
} from "@/lib/desktop/tauri-bridge";
import { buildAlbumHref } from "@/lib/utils/album-route";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

type LibraryTab =
  | "all"
  | "local"
  | "imported"
  | "liked"
  | "playlists"
  | "albums"
  | "artists"
  | "recent";

export function LibraryView() {
  const { language, t } = useTranslation();
  const isVi = language === "vi";
  const searchParams = useSearchParams();
  const rawTabParam = searchParams?.get("tab") ?? null;
  const validParamTab: LibraryTab =
    rawTabParam === "local" ||
    rawTabParam === "imported" ||
    rawTabParam === "liked" ||
    rawTabParam === "playlists" ||
    rawTabParam === "albums" ||
    rawTabParam === "artists" ||
    rawTabParam === "recent"
      ? rawTabParam
      : "all";

  const playTrack = usePlayerStore((s) => s.playTrack);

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
  const [scanningFolder, setScanningFolder] = useState(false);

  const [tabOverride, setTabOverride] = useState<{
    urlParam: string | null;
    tab: LibraryTab;
  } | null>(null);
  const tab: LibraryTab =
    tabOverride && tabOverride.urlParam === rawTabParam
      ? tabOverride.tab
      : validParamTab;
  const setTab = (nextTab: LibraryTab) => {
    setTabOverride({ urlParam: rawTabParam, tab: nextTab });
  };

  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<"recent" | "title">("recent");
  const [filterText, setFilterText] = useState("");
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const handleCreatePlaylist = (e: FormEvent) => {
    e.preventDefault();
    if (!newPlaylistTitle.trim()) return;
    createPlaylist(newPlaylistTitle);
    setNewPlaylistTitle("");
    setCreatingPlaylist(false);
    setTab("playlists");
  };

  const handlePickLocalFolder = async () => {
    if (!isTauriRuntime()) return;
    const folder = await pickLocalMusicFolder();
    if (!folder) return;
    setScanningFolder(true);
    try {
      const scanned = await scanLocalMusicFolder(folder);
      addLocalFolderTracks(folder, scanned.map(localAudioItemToPlayerTrack));
      setTab("local");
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

  let rawTracks: PlayerTrack[] = [];
  if (tab === "local") {
    rawTracks = localTracks;
  } else if (tab === "imported") {
    rawTracks = importedTracks;
  } else if (tab === "liked") {
    rawTracks = likedTracks;
  } else if (tab === "recent") {
    rawTracks = recentlyPlayed;
  } else if (tab === "all") {
    const seen = new Set<string>();
    for (const t of [...localTracks, ...importedTracks, ...likedTracks, ...recentlyPlayed]) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      rawTracks.push(t);
    }
  }

  const lowerFilter = filterText.trim().toLowerCase();
  const filteredTracks = lowerFilter
    ? rawTracks.filter(
        (t) =>
          t.title.toLowerCase().includes(lowerFilter) ||
          t.artistName.toLowerCase().includes(lowerFilter),
      )
    : rawTracks;

  const sortedTracks =
    sortBy === "title"
      ? [...filteredTracks].sort((a, b) => a.title.localeCompare(b.title))
      : filteredTracks;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            {t.libraryTitle}
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {t.librarySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTauriRuntime() ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={scanningFolder}
              onClick={() => void handlePickLocalFolder()}
            >
              <FolderPlus size={14} strokeWidth={1.6} />
              <span>
                {scanningFolder
                  ? isVi
                    ? "Đang quét nhạc..."
                    : "Scanning..."
                  : isVi
                    ? "Thêm thư mục nhạc"
                    : "Add local folder"}
              </span>
            </Button>
          ) : null}
          <Link
            href="/import"
            className="mussy-focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3 text-[13px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90"
          >
            <Link2 size={14} strokeWidth={1.5} />
            <span>{t.addFromLink}</span>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCreatingPlaylist((prev) => !prev)}
          >
            <Plus size={14} strokeWidth={1.5} />
            <span>{t.newPlaylist}</span>
          </Button>
        </div>
      </header>

      <CollapsiblePanel open={creatingPlaylist}>
        <form
          onSubmit={handleCreatePlaylist}
          className="mussy-frame flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
        >
          <input
            type="text"
            autoFocus={creatingPlaylist}
            aria-label="Playlist name"
            value={newPlaylistTitle}
            onChange={(e) => setNewPlaylistTitle(e.target.value)}
            placeholder={t.playlistNamePlaceholder}
            className="mussy-focus-ring h-9 min-w-[200px] flex-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-primary)]"
          />
          <Button type="submit" variant="primary" size="sm">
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
        </form>
      </CollapsiblePanel>

      {/* Tabs + Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: t.tabAllTracks },
              {
                id: "local",
                label: isVi
                  ? `Nhạc trong máy (${localTracks.length})`
                  : `Local (${localTracks.length})`,
              },
              { id: "imported", label: `${t.tabAddedLinks} (${importedTracks.length})` },
              { id: "liked", label: `${t.tabLiked} (${likedTracks.length})` },
              { id: "playlists", label: `${t.tabPlaylists} (${playlists.length})` },
              { id: "albums", label: `${t.tabAlbums} (${savedAlbums.length})` },
              { id: "artists", label: `${t.tabArtists} (${followedArtists.length})` },
              { id: "recent", label: t.tabRecent },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "mussy-focus-ring rounded-full border px-3 py-1 text-[12px] font-medium transition-colors duration-150 ease-[var(--ease-mussy)]",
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

        {tab !== "playlists" && tab !== "albums" && tab !== "artists" ? (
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
                className="mussy-focus-ring h-8 w-40 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-2 pl-7 text-[12px] text-[var(--text-primary)]"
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
        ) : null}
      </div>

      {/* Local Music Folders Bar */}
      {tab === "local" && localFolders.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 py-2.5">
          <span className="text-[11.5px] font-medium text-[var(--text-muted)]">
            {isVi ? "Thư mục đang theo dõi:" : "Watched folders:"}
          </span>
          {localFolders.map((folder) => {
            const folderName = folder.split(/[\\/]/).filter(Boolean).pop() ?? folder;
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
                  <RefreshCw size={11} className={scanningFolder ? "animate-spin" : undefined} />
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

      {/* Playlists View */}
      <div key={tab} className="animate-tab-enter">
      {tab === "playlists" ? (
        playlists.length === 0 ? (
          <StateCard
            icon={ListMusic}
            title={t.noPlaylistsYet}
            description={t.noPlaylistsYetDesc}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((pl, idx) => (
              <div
                key={pl.id}
                style={{ "--stagger-i": idx } as CSSProperties}
                className="animate-stagger-item mussy-frame flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 transition-[background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)]"
              >
                <div className="space-y-1">
                  <p className="text-[15px] font-medium text-[var(--text-primary)]">
                    {pl.title}
                  </p>
                  <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
                    {pl.tracks.length}{" "}
                    {language === "vi"
                      ? t.songsFullUnit
                      : pl.tracks.length === 1
                        ? "track"
                        : "tracks"}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={pl.tracks.length === 0}
                    onClick={() => {
                      const first = pl.tracks[0];
                      if (first) playTrack(first, pl.tracks, 0);
                    }}
                  >
                    <Play size={13} strokeWidth={1.5} />
                    <span>{t.play}</span>
                  </Button>
                  <button
                    type="button"
                    aria-label={`Delete playlist ${pl.title}`}
                    onClick={() => deletePlaylist(pl.id)}
                    className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--status-negative)]"
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === "albums" ? (
        savedAlbums.length === 0 ? (
          <StateCard
            icon={Disc3}
            title={t.noSavedAlbumsYet}
            description={t.noSavedAlbumsDesc}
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
                        <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />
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
      ) : tab === "artists" ? (
        followedArtists.length === 0 ? (
          <StateCard
            icon={User}
            title={t.noFollowedArtists}
            description={t.noFollowedArtistsDesc}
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
                  className="flex flex-col items-center gap-3 w-full"
                >
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-500/20 to-orange-600/30 border border-white/10 text-2xl font-bold text-[var(--accent)] shadow-md transition-transform group-hover:scale-105">
                    {artistName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 w-full">
                    <p className="truncate text-[15px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                      {artistName}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)]">{t.followedArtistBadge}</p>
                  </div>
                </Link>
                <div className="mt-4 flex w-full items-center justify-center gap-2">
                  <Link
                    href={`/artist/${encodeURIComponent(artistName)}`}
                    className="rounded-[8px] bg-[var(--bg-raised)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent)] hover:text-black transition-colors"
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
        )
      ) : sortedTracks.length === 0 ? (
        <StateCard
          icon={Library}
          title={tab === "imported" ? t.noAddedLinksYet : t.libraryEmpty}
          description={t.libraryEmptyDesc}
        />
      ) : viewMode === "grid" ? (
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
      ) : (
        <div className="mussy-frame rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
          {sortedTracks.map((track, idx) => (
            <div key={track.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <TrackRow track={track} queue={sortedTracks} index={idx} />
              </div>
              {tab === "imported" ? (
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
      )}
      </div>
    </div>
  );
}
