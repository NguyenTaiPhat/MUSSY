import { useState } from "react";
import {
  ArrowRight,
  Download,
  Heart,
  History,
  LogIn,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { YouTubeMusicLogo } from "@/components/brand/YouTubeMusicLogo";
import { ChangelogModal } from "@/components/desktop/ChangelogModal";
import { SettingsSyncBackupSection } from "@/components/settings/SettingsSyncBackupSection";
import {
  SettingsControlRow,
  SettingsGroup,
  SettingsToggleRow,
} from "@/components/settings/SettingsSectionPrimitives";
import {
  APP_CHANGELOG,
  CURRENT_APP_TAG,
  parseUpdateNotesLines,
} from "@/data/changelog";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

const APP_VERSION = CURRENT_APP_TAG;

export function SettingsSystemAccountSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const [changelogOpen, setChangelogOpen] = useState(false);

  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmAccount = useYtMusicStore((s) => s.account);
  const ytmSyncing = useYtMusicStore((s) => s.syncing);
  const ytmLastSyncedAt = useYtMusicStore((s) => s.lastSyncedAt);
  const ytmPlaylists = useYtMusicStore((s) => s.playlists);
  const ytmLikedSongs = useYtMusicStore((s) => s.likedSongs);
  const ytmError = useYtMusicStore((s) => s.error);
  const openYtmLogin = useYtMusicStore((s) => s.openLogin);
  const logoutYtm = useYtMusicStore((s) => s.logout);
  const syncYtmAll = useYtMusicStore((s) => s.syncAll);

  const startWithWindows = useDesktopStore((s) => s.startWithWindows);
  const setStartWithWindows = useDesktopStore((s) => s.setStartWithWindows);
  const discordRpcEnabled = useDesktopStore((s) => s.discordRpcEnabled);
  const setDiscordRpcEnabled = useDesktopStore((s) => s.setDiscordRpcEnabled);

  const autoUpdateEnabled = useDesktopStore((s) => s.autoUpdateEnabled);
  const setAutoUpdateEnabled = useDesktopStore((s) => s.setAutoUpdateEnabled);
  const updateStatus = useDesktopStore((s) => s.updateStatus);
  const availableVersion = useDesktopStore((s) => s.availableVersion);
  const updateNotes = useDesktopStore((s) => s.updateNotes);
  const updateError = useDesktopStore((s) => s.updateError);
  const checkForUpdates = useDesktopStore((s) => s.checkForUpdates);
  const installAvailableUpdate = useDesktopStore(
    (s) => s.installAvailableUpdate,
  );
  const parsedUpdateNotes = parseUpdateNotesLines(updateNotes);
  const latestChangelog = APP_CHANGELOG[0];

  const isAuthenticated = ytmStatus === "authenticated";
  const lastSyncText = ytmLastSyncedAt
    ? new Date(ytmLastSyncedAt).toLocaleTimeString(isVi ? "vi-VN" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const updateDescription = (() => {
    switch (updateStatus) {
      case "checking":
        return isVi
          ? "Đang kiểm tra bản cập nhật mới..."
          : "Checking for updates...";
      case "available":
        return isVi
          ? `Có phiên bản mới ${availableVersion ? `v${availableVersion}` : ""} sẵn sàng cài đặt.`
          : `New version ${availableVersion ? `v${availableVersion}` : ""} is ready to install.`;
      case "up_to_date":
        return isVi
          ? "Bạn đang sử dụng phiên bản mới nhất."
          : "You are running the latest version.";
      case "downloading":
        return isVi
          ? "Đang tải xuống và cài đặt bản cập nhật..."
          : "Downloading and installing update...";
      case "error":
        return (
          updateError ||
          (isVi
            ? "Không thể kiểm tra bản cập nhật lúc này."
            : "Unable to check for updates right now.")
        );
      default:
        return isVi
          ? "Kiểm tra bản phát hành mới từ GitHub Releases."
          : "Check GitHub Releases for newer desktop builds.";
    }
  })();

  return (
    <div className="space-y-6">
      <SettingsGroup
        title="YouTube Music Sync"
        description={
          isVi
            ? "Đồng bộ playlist, bài đã thích, lịch sử nghe và luồng âm thanh 256kbps Premium."
            : "Sync your playlists, liked tracks, history, and 256kbps Premium streams."
        }
        headerAction={
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
            <YouTubeMusicLogo size={16} />
            <span>
              {isAuthenticated
                ? isVi
                  ? "Đã kết nối"
                  : "Connected"
                : isVi
                  ? "Chưa đăng nhập"
                  : "Signed out"}
            </span>
          </span>
        }
      >
        {isAuthenticated ? (
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              {ytmAccount?.avatarUrl ? (
                <img
                  src={ytmAccount.avatarUrl}
                  alt={ytmAccount.name || "YouTube Music"}
                  className="h-10 w-10 shrink-0 rounded-full border border-[var(--border-hairline)] object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[14px] font-semibold text-[var(--text-primary)]">
                  {(ytmAccount?.name || "Y").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                  {ytmAccount?.name ||
                    (isVi ? "Tài khoản YouTube Music" : "YouTube Music Account")}
                </p>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                  {ytmAccount?.channelHandle || ytmAccount?.email || "YouTube Music"}
                  {" · "}
                  {ytmPlaylists.length} playlist · {ytmLikedSongs.length}{" "}
                  {isVi ? "đã thích" : "liked"}
                  {lastSyncText ? ` · ${lastSyncText}` : ""}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={ytmSyncing}
                onClick={() => void syncYtmAll()}
                className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={13}
                  strokeWidth={1.7}
                  className={cn(ytmSyncing && "animate-spin")}
                />
                <span>
                  {ytmSyncing
                    ? isVi
                      ? "Đang đồng bộ..."
                      : "Syncing..."
                    : isVi
                      ? "Đồng bộ ngay"
                      : "Sync now"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void logoutYtm()}
                className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-transparent px-3 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <LogOut size={13} strokeWidth={1.7} />
                <span>{isVi ? "Đăng xuất" : "Sign out"}</span>
              </button>
            </div>
          </div>
        ) : (
          <SettingsControlRow
            stackOnMobile
            label={
              isVi ? "Kết nối tài khoản YouTube Music" : "Sign in to YouTube Music"
            }
            description={
              isVi
                ? "Đăng nhập an toàn ngay trong cửa sổ ứng dụng desktop để đồng bộ thư viện."
                : "Sign in directly inside the desktop shell to sync your personal library."
            }
          >
            <button
              type="button"
              onClick={() => void openYtmLogin()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
            >
              <LogIn size={14} strokeWidth={1.8} />
              <span>{isVi ? "Đăng nhập" : "Sign in"}</span>
            </button>
          </SettingsControlRow>
        )}

        {ytmError ? (
          <div className="px-4 py-2.5 text-[12px] text-[var(--accent)]">
            {ytmError}
          </div>
        ) : null}
      </SettingsGroup>

      <SettingsSyncBackupSection />

      <SettingsGroup
        title={isVi ? "Tích hợp Windows & Discord" : "Desktop Integrations"}
        description={
          isVi
            ? "Hành vi khởi động hệ thống và chia sẻ trạng thái phát nhạc."
            : "System startup behavior and live playback status sharing."
        }
      >
        <SettingsToggleRow
          label={isVi ? "Khởi động cùng Windows" : "Launch on Windows startup"}
          description={
            isVi
              ? "Tự mở Mussy ở chế độ nền khi bạn đăng nhập vào Windows."
              : "Start Mussy automatically when you sign in to Windows."
          }
          checked={startWithWindows}
          onChange={(next) => void setStartWithWindows(next)}
        />

        <SettingsToggleRow
          label="Discord Rich Presence"
          description={
            isVi
              ? "Hiển thị tên bài hát, nghệ sĩ và ảnh bìa trên hồ sơ Discord khi đang nghe."
              : "Show currently playing track and cover art on your Discord profile."
          }
          checked={discordRpcEnabled}
          onChange={setDiscordRpcEnabled}
        />
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Cập nhật ứng dụng" : "Application Updates"}
        description={
          isVi
            ? "Quản lý phiên bản desktop và tự động kiểm tra bản vá mới."
            : "Manage desktop build version and automatic release checks."
        }
      >
        <SettingsControlRow
          stackOnMobile
          label={`Mussy Desktop · ${APP_VERSION}`}
          description={updateDescription}
        >
          {updateStatus === "available" ? (
            <button
              type="button"
              onClick={() => void installAvailableUpdate()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
            >
              <Download size={14} strokeWidth={1.8} />
              <span>
                {isVi
                  ? `Cập nhật ${availableVersion ? `v${availableVersion}` : "ngay"}`
                  : `Install ${availableVersion ? `v${availableVersion}` : "update"}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={
                updateStatus === "checking" || updateStatus === "downloading"
              }
              onClick={() => void checkForUpdates(false)}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={13}
                strokeWidth={1.7}
                className={cn(
                  (updateStatus === "checking" ||
                    updateStatus === "downloading") &&
                    "animate-spin",
                )}
              />
              <span>
                {isVi ? "Kiểm tra cập nhật" : "Check for updates"}
              </span>
            </button>
          )}
        </SettingsControlRow>

        {updateStatus === "available" && parsedUpdateNotes.length > 0 ? (
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-raised)]/40 px-4 py-3">
            <p className="text-[11.5px] font-semibold text-[var(--text-primary)]">
              {isVi
                ? `Có gì mới trong v${availableVersion}:`
                : `What's new in v${availableVersion}:`}
            </p>
            <ul className="mt-1.5 space-y-1 text-[12px] text-[var(--text-secondary)]">
              {parsedUpdateNotes.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <SettingsControlRow
          stackOnMobile
          label={isVi ? "Nhật ký cập nhật (Changelog)" : "Release Changelog"}
          description={
            latestChangelog
              ? `${latestChangelog.tag} — ${latestChangelog.title[isVi ? "vi" : "en"]}`
              : isVi
                ? "Xem các thay đổi mới nhất trong ứng dụng."
                : "Browse the latest changes in Mussy Desktop."
          }
        >
          <button
            type="button"
            onClick={() => setChangelogOpen(true)}
            className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-muted)]/35 hover:bg-[var(--bg-card)]"
          >
            <History size={13} strokeWidth={1.7} />
            <span>{isVi ? "Xem thay đổi" : "View changelog"}</span>
          </button>
        </SettingsControlRow>

        <SettingsToggleRow
          label={
            isVi
              ? "Tự động kiểm tra bản cập nhật khi mở app"
              : "Check for updates automatically"
          }
          description={
            isVi
              ? "Thông báo ngay khi có bản sửa lỗi hoặc tính năng mới."
              : "Notify when bug fixes or new desktop features ship."
          }
          checked={autoUpdateEnabled}
          onChange={setAutoUpdateEnabled}
        />
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Giới thiệu & Ủng hộ" : "About & Support"}
      >
        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <MussyLogo />
            <p className="text-[12px] text-[var(--text-secondary)]">
              {isVi
                ? `Phát triển bởi Nguyễn Tài Phát · Phiên bản ${APP_VERSION}`
                : `Built by Nguyen Tai Phat · Version ${APP_VERSION}`}
            </p>
          </div>
          <Link
            href="/support"
            className="mussy-focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35 sm:self-center"
          >
            <Heart
              size={13}
              strokeWidth={1.8}
              className="text-[var(--accent)]"
            />
            <span>{isVi ? "Ủng hộ dự án" : "Support Mussy"}</span>
            <ArrowRight
              size={13}
              strokeWidth={1.7}
              className="text-[var(--text-muted)]"
            />
          </Link>
        </div>
      </SettingsGroup>

      <ChangelogModal
        open={changelogOpen}
        onClose={() => setChangelogOpen(false)}
      />
    </div>
  );
}
