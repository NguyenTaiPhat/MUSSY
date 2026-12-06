"use client";

import { Link, usePathname, useSearchParams } from "@/lib/router";
import {
  BarChart3,
  Compass,
  Download,
  Heart,
  Home,
  Library,
  Link2,
  ListMusic,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { usePwaStore } from "@/components/pwa/PwaRegister";
import { useTranslation } from "@/stores/language-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import { cn } from "@/lib/utils/cn";

export function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activePlaylistParam = searchParams?.get("playlist") ?? null;
  const activeYtmPlaylistParam = searchParams?.get("ytmPlaylist") ?? null;
  const activeCreateParam = searchParams?.get("create") ?? null;
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const playlists = useUserLibraryStore((s) => s.playlists);
  const ytmPlaylists = useYtMusicStore((s) => s.playlists);
  const likedCount = useUserLibraryStore((s) => s.likedTracks.length);
  const deferredPrompt = usePwaStore((s) => s.deferredPrompt);
  const isStandalone = usePwaStore((s) => s.isStandalone);
  const promptInstall = usePwaStore((s) => s.promptInstall);
  const { language, t } = useTranslation();

  const navSections = [
    {
      title: t.discover,
      ariaLabel: "Discover navigation",
      items: [
        { href: "/", label: t.home, icon: Home },
        { href: "/search", label: t.search, icon: Search },
        { href: "/explore", label: t.explore, icon: Compass },
      ],
    },
    {
      title: t.library,
      ariaLabel: "Library navigation",
      items: [
        { href: "/library", label: t.library, icon: Library },
        { href: "/liked", label: t.likedSongs, icon: Heart },
        {
          href: "/recap",
          label: language === "vi" ? "Thống kê nghe nhạc" : "Listening Stats",
          icon: BarChart3,
        },
      ],
    },
  ];

  return (
    <aside
      aria-label="Primary sidebar"
      className={cn(
        "mussy-frame hidden md:sticky md:top-9 md:flex md:h-[calc(100dvh-2.25rem)] md:flex-col md:overflow-y-auto shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-rail)] p-4 md:pb-[100px] transition-[width,background-color,border-color] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]",
        collapsed ? "w-[72px]" : "w-[196px] lg:w-[228px] xl:w-[240px]",
      )}
    >
      <div
        className={cn(
          "flex gap-2",
          collapsed ? "flex-col items-center" : "h-9 items-center justify-between",
        )}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mussy-focus-ring shrink-0 rounded-[8px] transition-transform duration-[var(--duration-quick)] hover:scale-105 active:scale-95"
          >
            <MussyLogo compact />
          </button>
        ) : (
          <>
            <Link href="/" className="mussy-focus-ring rounded-[8px]">
              <MussyLogo compact={false} />
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="mussy-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] active:scale-90"
            >
              <PanelLeftClose size={16} strokeWidth={1.5} />
            </button>
          </>
        )}
      </div>

      {navSections.map((section) => {
        const isLibrarySection = section.ariaLabel === "Library navigation";
        const isCreatePlaylistActive =
          pathname === "/library" && activeCreateParam === "1";

        return (
          <nav
            key={section.ariaLabel}
            className="mt-6 flex flex-col gap-1"
            aria-label={section.ariaLabel}
          >
            {!collapsed && (
              <span className="px-2 pb-1 text-[12px] font-normal text-[var(--text-muted)]">
                {section.title}
              </span>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/library"
                  ? pathname === "/library" && !isCreatePlaylistActive
                  : pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-[14px] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-mussy)] active:scale-[0.985]",
                    active
                      ? "mussy-pill bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    <Icon
                      size={16}
                      strokeWidth={1.5}
                      className={active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}
                    />
                  </span>
                  {!collapsed && (
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span className="truncate">{item.label}</span>
                      {item.href === "/liked" && likedCount > 0 ? (
                        <span className="font-mono-time text-[11px] text-[var(--text-muted)]">
                          {likedCount}
                        </span>
                      ) : null}
                    </span>
                  )}
                </Link>
              );
            })}

            {isLibrarySection ? (
              <>
                <Link
                  href="/library?tab=playlists&create=1"
                  aria-current={isCreatePlaylistActive ? "page" : undefined}
                  title={collapsed ? t.createPlaylist : undefined}
                  className={cn(
                    "mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-[14px] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-mussy)] active:scale-[0.985]",
                    isCreatePlaylistActive
                      ? "mussy-pill bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    <Plus
                      size={16}
                      strokeWidth={1.6}
                      className={isCreatePlaylistActive ? "text-[var(--accent)]" : "text-[var(--accent)]"}
                    />
                  </span>
                  {!collapsed && <span className="truncate">{t.createPlaylist}</span>}
                </Link>

                {!collapsed && (playlists.length > 0 || ytmPlaylists.length > 0) ? (
                  <div className="mt-2 space-y-0.5 pl-1">
                    {playlists.slice(0, 8).map((pl) => {
                      const plActive =
                        pathname === "/library" && activePlaylistParam === pl.id;
                      return (
                        <Link
                          key={pl.id}
                          href={`/library?playlist=${encodeURIComponent(pl.id)}`}
                          aria-current={plActive ? "page" : undefined}
                          className={cn(
                            "mussy-focus-ring flex h-8 items-center justify-between gap-2 rounded-[8px] px-2 text-[13px] transition-colors",
                            plActive
                              ? "bg-[var(--bg-raised)] font-medium text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <ListMusic
                              size={14}
                              strokeWidth={1.5}
                              className={
                                plActive
                                  ? "shrink-0 text-[var(--accent)]"
                                  : "shrink-0 text-[var(--text-muted)]"
                              }
                            />
                            <span className="truncate">{pl.title}</span>
                          </span>
                          <span className="font-mono-time shrink-0 text-[10.5px] text-[var(--text-muted)]">
                            {pl.tracks.length}
                          </span>
                        </Link>
                      );
                    })}
                    {ytmPlaylists.slice(0, 4).map((pl) => {
                      const ytmActive =
                        pathname === "/library" && activeYtmPlaylistParam === pl.playlistId;
                      return (
                        <Link
                          key={pl.playlistId}
                          href={`/library?ytmPlaylist=${encodeURIComponent(pl.playlistId)}`}
                          aria-current={ytmActive ? "page" : undefined}
                          className={cn(
                            "mussy-focus-ring flex h-8 items-center justify-between gap-2 rounded-[8px] px-2 text-[13px] transition-colors",
                            ytmActive
                              ? "bg-[var(--bg-raised)] font-medium text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <ListMusic
                              size={14}
                              strokeWidth={1.5}
                              className={
                                ytmActive
                                  ? "shrink-0 text-[var(--accent)]"
                                  : "shrink-0 text-[var(--text-muted)]"
                              }
                            />
                            <span className="truncate">{pl.title}</span>
                          </span>
                          <span className="shrink-0 text-[10px] font-medium text-[var(--text-muted)]">
                            YTM
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </>
            ) : null}
          </nav>
        );
      })}

      <div className="mt-6 flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-4">
        {!collapsed && (
          <span className="px-2 pb-1 text-[12px] font-normal text-[var(--text-muted)]">
            {t.tools}
          </span>
        )}
        <Link
          href="/import"
          aria-current={pathname === "/import" ? "page" : undefined}
          title={collapsed ? t.addLink : undefined}
          aria-label={t.addLink}
          className={cn(
            "mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-left text-[14px] transition-colors duration-150 ease-[var(--ease-mussy)]",
            pathname === "/import"
              ? "bg-[var(--bg-raised)] font-medium text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
          )}
        >
          <span className="flex w-5 shrink-0 items-center justify-center">
            <Link2 size={16} strokeWidth={1.5} className="text-[var(--accent)]" />
          </span>
          {!collapsed && <span className="truncate">{t.addLink}</span>}
        </Link>

        <Link
          href="/settings/account"
          aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          title={collapsed ? t.settings : undefined}
          className={cn(
            "mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-[14px] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-mussy)] active:scale-[0.985]",
            pathname.startsWith("/settings")
              ? "mussy-pill bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
          )}
        >
          <span className="flex w-5 shrink-0 items-center justify-center">
            <Settings
              size={16}
              strokeWidth={1.5}
              className={pathname.startsWith("/settings") ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}
            />
          </span>
          {!collapsed && <span className="truncate">{t.settings}</span>}
        </Link>

        <Link
          href="/support"
          aria-current={pathname === "/support" ? "page" : undefined}
          title={collapsed ? (language === "vi" ? "Ủng hộ tác giả" : "Support") : undefined}
          className={cn(
            "mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-[14px] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-mussy)] active:scale-[0.985]",
            pathname === "/support"
              ? "mussy-pill bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
          )}
        >
          <span className="flex w-5 shrink-0 items-center justify-center">
            <Heart
              size={16}
              strokeWidth={1.6}
              className={pathname === "/support" ? "fill-[#ff6b3d] text-[#ff6b3d]" : "text-[#ff6b3d]"}
            />
          </span>
          {!collapsed && (
            <span className="truncate">
              {language === "vi" ? "Ủng hộ tác giả" : "Support Author"}
            </span>
          )}
        </Link>

        <button
          type="button"
          title={collapsed ? (language === "vi" ? "Mã nguồn mở (GitHub)" : "Open Source (GitHub)") : undefined}
          onClick={async () => {
            const url = "https://github.com/NguyenTaiPhat/MUSSY";
            if (isTauriRuntime()) {
              try {
                const { openUrl } = await import("@tauri-apps/plugin-opener");
                await openUrl(url);
                return;
              } catch {
                // fallback
              }
            }
            window.open(url, "_blank", "noopener,noreferrer");
          }}
          className="mussy-focus-ring flex h-9 cursor-pointer items-center gap-2 rounded-[8px] px-2 text-left text-[14px] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
        >
          <span className="flex w-5 shrink-0 items-center justify-center text-[var(--text-muted)]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5C0 17.8 3.44 22.3 8.21 23.89C8.81 24 9.03 23.63 9.03 23.31C9.03 23.03 9.02 22.09 9.01 21.09C5.67 21.82 4.97 19.67 4.97 19.67C4.42 18.29 3.63 17.92 3.63 17.92C2.54 17.17 3.71 17.19 3.71 17.19C4.92 17.27 5.55 18.43 5.55 18.43C6.62 20.27 8.37 19.74 9.06 19.43C9.17 18.65 9.48 18.12 9.82 17.82C7.16 17.52 4.36 16.49 4.36 11.9C4.36 10.59 4.83 9.52 5.6 8.68C5.48 8.38 5.06 7.15 5.72 5.49C5.72 5.49 6.73 5.17 9.02 6.72C9.98 6.45 11 6.32 12.01 6.32C13.02 6.32 14.04 6.45 15 6.72C17.29 5.17 18.29 5.49 18.29 5.49C18.95 7.15 18.54 8.38 18.42 8.68C19.19 9.52 19.65 10.59 19.65 11.9C19.65 16.5 16.85 17.51 14.18 17.81C14.61 18.18 14.99 18.91 14.99 20.03C14.99 21.64 14.98 22.93 14.98 23.31C14.98 23.63 15.2 24.01 15.81 23.89C20.57 22.3 24 17.8 24 12.5C24 5.87 18.63 0.5 12 0.5Z" />
            </svg>
          </span>
          {!collapsed && (
            <span className="truncate">
              {language === "vi" ? "Mã nguồn mở" : "Open Source"}
            </span>
          )}
        </button>

        {deferredPrompt && !isStandalone ? (
          <button
            type="button"
            title={
              collapsed
                ? language === "vi"
                  ? "Cài đặt ứng dụng"
                  : "Install app"
                : undefined
            }
            aria-label={language === "vi" ? "Cài đặt ứng dụng" : "Install app"}
            onClick={() => void promptInstall()}
            className="mussy-focus-ring flex h-9 items-center gap-2 rounded-[8px] px-2 text-left text-[14px] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            <span className="flex w-5 shrink-0 items-center justify-center">
              <Download size={16} strokeWidth={1.5} className="text-[var(--accent)]" />
            </span>
            {!collapsed && (
              <span className="truncate">
                {language === "vi" ? "Cài đặt ứng dụng" : "Install app"}
              </span>
            )}
          </button>
        ) : null}
      </div>

    </aside>
  );
}
