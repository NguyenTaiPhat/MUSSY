"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import {
  Disc3,
  FolderPlus,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Moon,
  PictureInPicture2,
  Play,
  Radio,
  Search,
  Settings,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import {
  isTauriRuntime,
  localAudioItemToPlayerTrack,
  pickLocalMusicFolder,
  safeInvoke,
  scanLocalMusicFolder,
  ytmItemToPlayerTrack,
  type YtmTrackItem,
} from "@/lib/desktop/tauri-bridge";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

interface PaletteItem {
  id: string;
  section: "action" | "library" | "online";
  title: string;
  subtitle?: string;
  coverUrl?: string | null;
  icon?: typeof Search;
  badge?: string;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const { language } = useTranslation();
  const isVi = language === "vi";

  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [onlineTracks, setOnlineTracks] = useState<PlayerTrack[]>([]);
  const [loadingOnline, setLoadingOnline] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const autoplayEnabled = usePlayerStore((s) => s.autoplayEnabled);
  const setAutoplayEnabled = usePlayerStore((s) => s.setAutoplayEnabled);

  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const localTracks = useUserLibraryStore((s) => s.localTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const playlists = useUserLibraryStore((s) => s.playlists);
  const followedArtists = useUserLibraryStore((s) => s.followedArtists);
  const addLocalFolderTracks = useUserLibraryStore(
    (s) => s.addLocalFolderTracks,
  );

  // Global Ctrl+K / Cmd+K + custom window event trigger
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mussy:open-command-palette", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mussy:open-command-palette", onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setSelectedIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    } else {
      setQuery("");
      setOnlineTracks([]);
      setLoadingOnline(false);
      abortRef.current?.abort();
    }
  }, [open]);

  // Debounced live YouTube Music search
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOnlineTracks([]);
      setLoadingOnline(false);
      return;
    }

    setLoadingOnline(true);
    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        if (isTauriRuntime()) {
          const items = await safeInvoke<YtmTrackItem[]>("ytm_search", {
            query: trimmed,
            limit: 6,
          });
          if (!controller.signal.aborted) {
            setOnlineTracks(
              Array.isArray(items) ? items.map(ytmItemToPlayerTrack) : [],
            );
          }
        } else {
          const res = await fetch(
            `/api/external/search?source=youtube_embed&limit=6&q=${encodeURIComponent(trimmed)}`,
            { signal: controller.signal },
          );
          if (res.ok && !controller.signal.aborted) {
            const json = (await res.json()) as {
              data?: { tracks?: PlayerTrack[] };
              tracks?: PlayerTrack[];
            };
            setOnlineTracks(json.data?.tracks ?? json.tracks ?? []);
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setOnlineTracks([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingOnline(false);
        }
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: PaletteItem[] = [
      {
        id: "act-theme",
        section: "action",
        title:
          theme === "dark"
            ? isVi
              ? "Chuyển sang giao diện Sáng"
              : "Switch to Light theme"
            : isVi
              ? "Chuyển sang giao diện Tối"
              : "Switch to Dark theme",
        subtitle: isVi ? "Giao diện" : "Appearance",
        icon: theme === "dark" ? Sun : Moon,
        run: () => toggleTheme(),
      },
      {
        id: "act-radio",
        section: "action",
        title: autoplayEnabled
          ? isVi
            ? "Tắt Radio tự động"
            : "Disable Auto Radio"
          : isVi
            ? "Bật Radio tự động"
            : "Enable Auto Radio",
        subtitle: isVi
          ? "Tự phát bài tương tự khi hết hàng chờ"
          : "Autoplay similar tracks when queue ends",
        icon: Radio,
        run: () => {
          const next = !autoplayEnabled;
          setAutoplayEnabled(next);
          try {
            window.localStorage.setItem("mussy:autoplay-enabled", String(next));
          } catch {
            // ignore
          }
        },
      },
      {
        id: "act-recap",
        section: "action",
        title: isVi ? "Mở Mussy Recap & Nhãn dán" : "Open Mussy Recap & Stickers",
        subtitle: isVi ? "Thống kê nghe nhạc & tạo thẻ PNG" : "Listening stats & PNG card",
        icon: Sparkles,
        run: () => router.push("/recap"),
      },
      {
        id: "act-settings",
        section: "action",
        title: isVi ? "Mở Cài đặt" : "Open Settings",
        subtitle: isVi ? "Phím tắt, Discord RPC, cập nhật" : "Hotkeys, Discord RPC, updates",
        icon: Settings,
        run: () => router.push("/settings"),
      },
    ];

    if (isTauriRuntime()) {
      quickActions.push(
        {
          id: "act-widget",
          section: "action",
          title: isVi ? "Bật / tắt Widget nổi" : "Toggle Floating Widget",
          subtitle: "Desktop",
          icon: PictureInPicture2,
          run: () => void useDesktopStore.getState().toggleWidget(),
        },
        {
          id: "act-mini-lyrics",
          section: "action",
          title: isVi ? "Bật / tắt Mini Lyrics" : "Toggle Mini Lyrics",
          subtitle: "Desktop",
          icon: Mic2,
          run: () => void useDesktopStore.getState().toggleMiniLyrics(),
        },
        {
          id: "act-local-folder",
          section: "action",
          title: isVi ? "Thêm thư mục nhạc trong máy" : "Add local music folder",
          subtitle: "MP3, FLAC, WAV, M4A",
          icon: FolderPlus,
          run: () => {
            void (async () => {
              const folder = await pickLocalMusicFolder();
              if (!folder) return;
              const scanned = await scanLocalMusicFolder(folder);
              const tracks = scanned.map(localAudioItemToPlayerTrack);
              addLocalFolderTracks(folder, tracks);
              router.push("/library?tab=local");
            })();
          },
        },
      );
    }

    const filteredActions = q
      ? quickActions.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            (a.subtitle?.toLowerCase().includes(q) ?? false),
        )
      : quickActions;

    // Library matches (local files, liked songs, recent, playlists, followed artists)
    const libraryItems: PaletteItem[] = [];
    const seenTrackIds = new Set<string>();
    const combinedLibTracks = [...localTracks, ...likedTracks, ...recentlyPlayed];

    for (const track of combinedLibTracks) {
      if (seenTrackIds.has(track.id)) continue;
      if (
        q &&
        !track.title.toLowerCase().includes(q) &&
        !track.artistName.toLowerCase().includes(q)
      ) {
        continue;
      }
      seenTrackIds.add(track.id);
      libraryItems.push({
        id: `lib-${track.id}`,
        section: "library",
        title: track.title,
        subtitle: track.artistName,
        coverUrl: track.coverUrl,
        badge: track.id.startsWith("local:file:")
          ? isVi
            ? "Trong máy"
            : "Local"
          : track.durationSec > 0
            ? formatDuration(track.durationSec)
            : undefined,
        run: () => playTrack(track, [track], 0),
      });
      if (libraryItems.length >= (q ? 6 : 4)) break;
    }

    if (q) {
      for (const pl of playlists) {
        if (!pl.title.toLowerCase().includes(q)) continue;
        libraryItems.push({
          id: `pl-${pl.id}`,
          section: "library",
          title: pl.title,
          subtitle: isVi
            ? `Danh sách phát · ${pl.tracks.length} bài`
            : `Playlist · ${pl.tracks.length} tracks`,
          icon: ListMusic,
          run: () => router.push("/library?tab=playlists"),
        });
      }

      for (const artist of followedArtists) {
        if (!artist.toLowerCase().includes(q)) continue;
        libraryItems.push({
          id: `art-${artist}`,
          section: "library",
          title: artist,
          subtitle: isVi ? "Nghệ sĩ đang theo dõi" : "Followed artist",
          icon: User,
          run: () => router.push(`/artists/${encodeURIComponent(artist)}`),
        });
      }
    }

    const onlineItems: PaletteItem[] = onlineTracks.map((track) => ({
      id: `ytm-${track.id}`,
      section: "online",
      title: track.title,
      subtitle: track.artistName,
      coverUrl: track.coverUrl,
      badge: track.durationSec > 0 ? formatDuration(track.durationSec) : undefined,
      run: () => playTrack(track, onlineTracks, onlineTracks.indexOf(track)),
    }));

    return [...libraryItems, ...onlineItems, ...filteredActions];
  }, [
    query,
    theme,
    isVi,
    autoplayEnabled,
    likedTracks,
    localTracks,
    recentlyPlayed,
    playlists,
    followedArtists,
    onlineTracks,
    toggleTheme,
    setAutoplayEnabled,
    router,
    playTrack,
    addLocalFolderTracks,
  ]);

  useEffect(() => {
    setSelectedIndex((prev) =>
      items.length === 0 ? 0 : Math.min(prev, items.length - 1),
    );
  }, [items.length]);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), 185);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  if (!rendered) return null;

  const executeItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    setOpen(false);
    item.run();
  };

  return (
    <div
      role={open ? "dialog" : undefined}
      aria-modal={open ? "true" : undefined}
      aria-hidden={!open || undefined}
      aria-label={isVi ? "Bảng lệnh nhanh" : "Command Palette"}
      data-state={open ? "open" : "closed"}
      onAnimationEnd={(e) => {
        if (!open && e.target === e.currentTarget) {
          setRendered(false);
        }
      }}
      className={cn(
        "fixed inset-0 z-[80] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm",
        open
          ? "animate-modal-backdrop"
          : "animate-modal-backdrop-exit pointer-events-none",
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        className={cn(
          "mussy-dock-glass mussy-frame w-full max-w-[580px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 shadow-[0_28px_80px_-16px_rgba(0,0,0,0.65)]",
          open ? "animate-modal-surface" : "animate-modal-surface-exit",
        )}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search size={17} strokeWidth={2} className="shrink-0 text-[var(--accent)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) =>
                  items.length > 0 ? (i + 1) % items.length : 0,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) =>
                  items.length > 0 ? (i - 1 + items.length) % items.length : 0,
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                executeItem(items[selectedIndex]);
              }
            }}
            placeholder={
              isVi
                ? "Tìm bài hát, nhạc trong máy, hoặc chạy lệnh nhanh..."
                : "Search tracks, local library, or run a command..."
            }
            className="w-full bg-transparent text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
          />
          {loadingOnline ? (
            <Loader2 size={15} className="shrink-0 animate-spin text-[var(--text-muted)]" />
          ) : (
            <kbd className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              ESC
            </kbd>
          )}
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
              {isVi ? "Không tìm thấy kết quả phù hợp." : "No matching results."}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {items.map((item, idx) => {
                const selected = idx === selectedIndex;
                const Icon = item.icon ?? Disc3;
                const safeCover = upgradeArtworkUrl(item.coverUrl, {
                  mode: "thumb",
                  size: 160,
                });

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => executeItem(item)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100",
                        selected
                          ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]/60",
                      )}
                    >
                      {safeCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={safeCover}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border-hairline)] object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
                          <Icon
                            size={15}
                            strokeWidth={1.8}
                            className={
                              item.section === "action"
                                ? "text-[var(--accent)]"
                                : "text-[var(--text-muted)]"
                            }
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        {item.subtitle ? (
                          <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                            {item.subtitle}
                          </p>
                        ) : null}
                      </div>

                      {item.badge ? (
                        <span className="font-mono-time shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)]">
                          {item.badge}
                        </span>
                      ) : item.section === "library" || item.section === "online" ? (
                        <Play
                          size={13}
                          className={cn(
                            "shrink-0 transition-opacity",
                            selected ? "text-[var(--accent)] opacity-100" : "opacity-0",
                          )}
                        />
                      ) : (
                        <Heart size={0} className="hidden" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>
            {isVi
              ? "↑↓ di chuyển · Enter chọn · Esc đóng"
              : "↑↓ navigate · Enter select · Esc close"}
          </span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
