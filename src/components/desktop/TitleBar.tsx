import {
  Maximize2,
  Minus,
  PictureInPicture2,
  RefreshCw,
  Smartphone,
  X,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { YouTubeMusicLogo } from "@/components/brand/YouTubeMusicLogo";
import {
  closeOrHideWindow,
  isTauriRuntime,
  minimizeWindow,
  toggleMaximizeWindow,
} from "@/lib/desktop/tauri-bridge";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanConnectStore } from "@/stores/lan-connect-store";
import { useTranslation } from "@/stores/language-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function TitleBar() {
  const { language } = useTranslation();
  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const updateAvailable = useDesktopStore(
    (s) => s.updateStatus === "available",
  );
  const toggleWidget = useDesktopStore((s) => s.toggleWidget);

  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmAccount = useYtMusicStore((s) => s.account);
  const ytmSyncing = useYtMusicStore((s) => s.syncing);
  const openLogin = useYtMusicStore((s) => s.openLogin);
  const syncAll = useYtMusicStore((s) => s.syncAll);
  const lanPairedPeer = useLanConnectStore((s) => s.pairedPeer);
  const openLanModal = useLanConnectStore((s) => s.openModal);

  const inTauri = isTauriRuntime();

  return (
    <header className="sticky top-0 z-50 flex h-9 w-full select-none items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5">
      {/* Left: App Brand (draggable) */}
      <div
        data-tauri-drag-region
        className="flex h-full items-center gap-2 pl-1 text-[12px] font-semibold tracking-tight text-[var(--text-primary)]"
      >
        <MussyLogo compact className="pointer-events-none [&_svg]:h-5 [&_svg]:w-5" />
        <span className="pointer-events-none">Mussy</span>
      </div>

      {/* Center: Drag Spacer */}
      <div data-tauri-drag-region className="h-full flex-1" />

      {/* Right: Desktop Quick Actions + Window Controls (NOT draggable so clicks always fire) */}
      <div className="flex items-center gap-1">
        {/* YouTube Music Sync Pill */}
        {ytmStatus === "authenticated" && ytmAccount ? (
          <button
            type="button"
            onClick={() => void syncAll()}
            title={
              language === "vi"
                ? `Đã đồng bộ YT Music (${ytmAccount.name ?? "Account"}) — Bấm để đồng bộ lại`
                : `YT Music Synced (${ytmAccount.name ?? "Account"}) — Click to refresh`
            }
            className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50"
          >
            {ytmAccount.avatarUrl ? (
              <img
                src={ytmAccount.avatarUrl}
                alt={ytmAccount.name ?? "YT Music"}
                referrerPolicy="no-referrer"
                className="h-4 w-4 rounded-full object-cover"
              />
            ) : (
              <YouTubeMusicLogo size={13} />
            )}
            <span className="max-w-[110px] truncate">
              {ytmAccount.name || "YT Music"}
            </span>
            <RefreshCw
              size={11}
              className={cn(
                "text-[var(--text-muted)]",
                ytmSyncing && "animate-spin text-[var(--accent)]",
              )}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void openLogin()}
            title={
              language === "vi"
                ? "Đăng nhập & đồng bộ YouTube Music"
                : "Sign in & sync YouTube Music"
            }
            className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md bg-white/[0.07] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-white/[0.13]"
          >
            <YouTubeMusicLogo size={13} />
            <span>{language === "vi" ? "Đồng bộ YT Music" : "Sync YT Music"}</span>
          </button>
        )}

        {/* Mussy Connect (Phone ↔ PC Instant Sync & Playback Handoff) */}
        <button
          type="button"
          onClick={openLanModal}
          title={
            lanPairedPeer
              ? language === "vi"
                ? `Đang kết nối với ${lanPairedPeer.deviceName} — Bấm để phát tiếp / đồng bộ`
                : `Live linked with ${lanPairedPeer.deviceName}`
              : language === "vi"
                ? "Kết nối nhanh với điện thoại bằng mã 6 số hoặc QR"
                : "Quick pair with phone via 6-digit PIN or QR"
          }
          className={cn(
            "inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors",
            lanPairedPeer
              ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/22"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
          )}
        >
          <Smartphone size={12} />
          {lanPairedPeer ? (
            <>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span className="max-w-[96px] truncate">
                {lanPairedPeer.deviceName}
              </span>
            </>
          ) : (
            <span className="hidden sm:inline">
              {language === "vi" ? "Kết nối ĐT" : "Connect"}
            </span>
          )}
        </button>

        {/* Toggle Desktop Floating Widget */}
        <button
          type="button"
          onClick={() => void toggleWidget()}
          title={
            language === "vi"
              ? "Bật/Tắt Desktop Widget (Ctrl+Alt+W)"
              : "Toggle Desktop Widget (Ctrl+Alt+W)"
          }
          className={cn(
            "inline-flex h-6 w-7 items-center justify-center rounded-md transition-colors",
            widgetOpen
              ? "bg-[var(--accent)]/20 text-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
          )}
        >
          <PictureInPicture2 size={13} />
        </button>

        <Link
          href="/settings"
          title={
            updateAvailable
              ? language === "vi"
                ? "Có bản cập nhật mới — Mở Cài đặt"
                : "New update available — Open Settings"
              : language === "vi"
                ? "Cài đặt ứng dụng"
                : "Desktop Settings"
          }
          className="relative hidden h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] sm:inline-flex"
        >
          <span>{language === "vi" ? "Cài đặt" : "Settings"}</span>
          {updateAvailable ? (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff6b3d]" />
          ) : null}
        </Link>

        {/* Windows Native Caption Buttons */}
        {inTauri ? (
          <div className="ml-1 flex items-center border-l border-[var(--border-hairline)] pl-1">
            <button
              type="button"
              aria-label="Minimize"
              onClick={() => void minimizeWindow()}
              className="flex h-7 w-9 items-center justify-center rounded text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              aria-label="Maximize"
              onClick={() => void toggleMaximizeWindow()}
              className="flex h-7 w-9 items-center justify-center rounded text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <Maximize2 size={11} />
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={() => void closeOrHideWindow()}
              className="flex h-7 w-9 items-center justify-center rounded text-[var(--text-secondary)] transition-colors hover:bg-[#e81123] hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
