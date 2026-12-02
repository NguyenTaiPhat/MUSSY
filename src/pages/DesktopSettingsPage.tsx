import { useState } from "react";
import {
  Captions,
  CheckCircle2,
  Download,
  Keyboard,
  LogIn,
  LogOut,
  Monitor,
  Music2,
  PictureInPicture2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { YouTubeMusicLogo } from "@/components/brand/YouTubeMusicLogo";
import { SupportCard } from "@/components/desktop/SupportCard";
import { DEFAULT_HOTKEYS, type HotkeyBindings } from "@/lib/desktop/tauri-bridge";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";
import { useUIStore } from "@/stores/ui-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function DesktopSettingsPage() {
  const { language, setLanguage } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmAccount = useYtMusicStore((s) => s.account);
  const ytmSyncing = useYtMusicStore((s) => s.syncing);
  const ytmLastSyncedAt = useYtMusicStore((s) => s.lastSyncedAt);
  const ytmPlaylists = useYtMusicStore((s) => s.playlists);
  const ytmLiked = useYtMusicStore((s) => s.likedSongs);
  const openLogin = useYtMusicStore((s) => s.openLogin);
  const logout = useYtMusicStore((s) => s.logout);
  const syncAll = useYtMusicStore((s) => s.syncAll);

  const closeToTray = useDesktopStore((s) => s.closeToTray);
  const setCloseToTray = useDesktopStore((s) => s.setCloseToTray);
  const startWithWindows = useDesktopStore((s) => s.startWithWindows);
  const setStartWithWindows = useDesktopStore((s) => s.setStartWithWindows);
  const autoUpdateEnabled = useDesktopStore((s) => s.autoUpdateEnabled);
  const setAutoUpdateEnabled = useDesktopStore((s) => s.setAutoUpdateEnabled);
  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const widgetAlwaysOnTop = useDesktopStore((s) => s.widgetAlwaysOnTop);
  const setWidgetAlwaysOnTop = useDesktopStore((s) => s.setWidgetAlwaysOnTop);
  const toggleWidget = useDesktopStore((s) => s.toggleWidget);
  const miniLyricsOpen = useDesktopStore((s) => s.miniLyricsOpen);
  const miniLyricsAlwaysOnTop = useDesktopStore((s) => s.miniLyricsAlwaysOnTop);
  const miniLyricsClickThrough = useDesktopStore(
    (s) => s.miniLyricsClickThrough,
  );
  const miniLyricsFontSize = useDesktopStore((s) => s.miniLyricsFontSize);
  const miniLyricsOpacity = useDesktopStore((s) => s.miniLyricsOpacity);
  const setMiniLyricsSettings = useDesktopStore((s) => s.setMiniLyricsSettings);
  const toggleMiniLyrics = useDesktopStore((s) => s.toggleMiniLyrics);
  const hotkeys = useDesktopStore((s) => s.hotkeys);
  const setHotkeys = useDesktopStore((s) => s.setHotkeys);

  const updateStatus = useDesktopStore((s) => s.updateStatus);
  const availableVersion = useDesktopStore((s) => s.availableVersion);
  const updateError = useDesktopStore((s) => s.updateError);
  const checkForUpdates = useDesktopStore((s) => s.checkForUpdates);
  const installAvailableUpdate = useDesktopStore(
    (s) => s.installAvailableUpdate,
  );

  const [draftHotkeys, setDraftHotkeys] = useState<HotkeyBindings>(hotkeys);
  const isVi = language === "vi";

  const saveHotkeys = async () => {
    await setHotkeys(draftHotkeys);
  };

  const resetHotkeys = async () => {
    setDraftHotkeys(DEFAULT_HOTKEYS);
    await setHotkeys(DEFAULT_HOTKEYS);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <div className="space-y-1">
        <h1 className="text-[26px] font-semibold tracking-tight text-[var(--text-primary)]">
          {isVi ? "Cài đặt" : "Settings"}
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">
          {isVi
            ? "Quản lý đồng bộ YouTube Music, Widget màn hình, Mini Lyrics nổi, phím tắt toàn cục và cập nhật tự động."
            : "Manage YouTube Music sync, Desktop Widget, Floating Mini Lyrics, global hotkeys, and auto-updates."}
        </p>
      </div>

      {/* 1. YouTube Music Sync */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-2.5">
          <YouTubeMusicLogo size={18} />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {isVi ? "Tài khoản & Đồng bộ YouTube Music" : "YouTube Music Sync"}
          </h2>
        </div>

        {ytmStatus === "authenticated" && ytmAccount ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]/50 p-4">
            <div className="flex items-center gap-3">
              {ytmAccount.avatarUrl ? (
                <img
                  src={ytmAccount.avatarUrl}
                  alt={ytmAccount.name ?? "YouTube Music"}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)]/20 text-[var(--accent)]">
                  <Music2 size={20} />
                </div>
              )}
              <div>
                <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {ytmAccount.name || "YouTube Music Account"}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {ytmAccount.channelHandle || ytmAccount.email || "Connected"}{" "}
                  · {ytmLiked.length} {isVi ? "bài thích" : "liked"} ·{" "}
                  {ytmPlaylists.length} playlists
                </p>
                {ytmLastSyncedAt ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {isVi ? "Đồng bộ gần nhất:" : "Last synced:"}{" "}
                    {new Date(ytmLastSyncedAt).toLocaleTimeString()}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void syncAll()}
                disabled={ytmSyncing}
              >
                <RefreshCw
                  size={13}
                  className={ytmSyncing ? "animate-spin" : ""}
                />
                <span>{isVi ? "Đồng bộ" : "Sync"}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void logout()}
              >
                <LogOut size={13} />
                <span>{isVi ? "Đăng xuất" : "Sign out"}</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]/40 p-4">
            <p className="max-w-md text-[12.5px] text-[var(--text-secondary)]">
              {isVi
                ? "Đăng nhập bằng tài khoản Google của bạn qua cửa sổ YouTube Music bảo mật. Phiên đăng nhập được mã hóa lưu cục bộ trong Windows Credential Manager."
                : "Sign in securely through YouTube Music. Your session is stored locally in Windows Credential Manager."}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void openLogin()}
            >
              <LogIn size={14} />
              <span>
                {isVi ? "Đăng nhập YouTube Music" : "Sign in to YouTube Music"}
              </span>
            </Button>
          </div>
        )}
      </section>

      {/* 2. System Tray, RAM & Windows Integration */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-2.5">
          <Monitor size={18} className="text-[var(--accent)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {isVi ? "Hệ thống & Tối ưu RAM" : "System & Performance"}
          </h2>
        </div>

        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi
                  ? "Đóng cửa sổ sẽ thu gọn xuống System Tray"
                  : "Minimize to System Tray on close"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Giữ nhạc phát ngầm và giải phóng tài nguyên hiển thị khi ẩn cửa sổ chính."
                  : "Keep audio running in background and lower UI memory usage when hidden."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={closeToTray}
              onChange={(e) => setCloseToTray(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi ? "Khởi động cùng Windows" : "Launch at Windows startup"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Tự mở Mussy mỗi khi bật máy tính."
                  : "Automatically start Mussy when you sign in to Windows."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={startWithWindows}
              onChange={(e) => void setStartWithWindows(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
            <span className="text-[13px] font-medium text-[var(--text-primary)]">
              {isVi ? "Giao diện & Ngôn ngữ" : "Appearance & Language"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark"
                  ? isVi
                    ? "Tối (Dark)"
                    : "Dark"
                  : isVi
                    ? "Sáng (Light)"
                    : "Light"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLanguage(isVi ? "en" : "vi")}
              >
                {isVi ? "Tiếng Việt" : "English"}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Desktop Widget & Mini Lyrics */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-2.5">
          <PictureInPicture2 size={18} className="text-[var(--accent)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {isVi
              ? "Desktop Widget & Mini Lyrics nổi"
              : "Desktop Widget & Floating Mini Lyrics"}
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                Desktop Widget
              </span>
              <Button
                variant={widgetOpen ? "primary" : "secondary"}
                size="sm"
                onClick={() => void toggleWidget()}
              >
                {widgetOpen
                  ? isVi
                    ? "Đang bật"
                    : "Visible"
                  : isVi
                    ? "Mở Widget"
                    : "Show Widget"}
              </Button>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>{isVi ? "Luôn nổi trên cửa sổ khác" : "Always on top"}</span>
              <input
                type="checkbox"
                checked={widgetAlwaysOnTop}
                onChange={(e) => setWidgetAlwaysOnTop(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </div>

          <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
                <Captions size={14} className="text-[var(--accent)]" />
                Mini Lyrics
              </span>
              <Button
                variant={miniLyricsOpen ? "primary" : "secondary"}
                size="sm"
                onClick={() => void toggleMiniLyrics()}
              >
                {miniLyricsOpen
                  ? isVi
                    ? "Đang bật"
                    : "Visible"
                  : isVi
                    ? "Mở Lyrics nổi"
                    : "Show Lyrics"}
              </Button>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>{isVi ? "Luôn nổi (Always on top)" : "Always on top"}</span>
              <input
                type="checkbox"
                checked={miniLyricsAlwaysOnTop}
                onChange={(e) =>
                  setMiniLyricsSettings({
                    miniLyricsAlwaysOnTop: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>
                {isVi ? "Xuyên chuột (Click-through)" : "Click-through lock"}
              </span>
              <input
                type="checkbox"
                checked={miniLyricsClickThrough}
                onChange={(e) =>
                  setMiniLyricsSettings({
                    miniLyricsClickThrough: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                <span>{isVi ? "Cỡ chữ" : "Font size"}</span>
                <span>{miniLyricsFontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={32}
                value={miniLyricsFontSize}
                onChange={(e) =>
                  setMiniLyricsSettings({
                    miniLyricsFontSize: Number(e.target.value),
                  })
                }
                className="w-full accent-[var(--accent)]"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                <span>{isVi ? "Độ mờ nền" : "Opacity"}</span>
                <span>{Math.round(miniLyricsOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={Math.round(miniLyricsOpacity * 100)}
                onChange={(e) =>
                  setMiniLyricsSettings({
                    miniLyricsOpacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[var(--accent)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Global Hotkeys */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Keyboard size={18} className="text-[var(--accent)]" />
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              {isVi ? "Phím tắt toàn cục (Global Hotkeys)" : "Global Hotkeys"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void resetHotkeys()}
            >
              <RotateCcw size={12} />
              <span>{isVi ? "Mặc định" : "Reset"}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void saveHotkeys()}
            >
              <span>{isVi ? "Áp dụng" : "Apply"}</span>
            </Button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {(
            [
              ["playPause", isVi ? "Phát / Tạm dừng" : "Play / Pause"],
              ["nextTrack", isVi ? "Bài tiếp theo" : "Next track"],
              ["prevTrack", isVi ? "Bài trước đó" : "Previous track"],
              ["toggleWidget", isVi ? "Bật / Tắt Widget" : "Toggle Widget"],
              [
                "toggleMiniLyrics",
                isVi ? "Bật / Tắt Mini Lyrics" : "Toggle Mini Lyrics",
              ],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] px-3 py-2"
            >
              <span className="text-[12.5px] text-[var(--text-secondary)]">
                {label}
              </span>
              <input
                type="text"
                value={draftHotkeys[key]}
                onChange={(e) =>
                  setDraftHotkeys((prev) => ({ ...prev, [key]: e.target.value }))
                }
                className="w-36 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-right font-mono text-[11.5px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          ))}
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          {isVi
            ? "Phím Media phần cứng trên bàn phím (Play/Pause, Next, Prev) luôn được hỗ trợ song song."
            : "Hardware Media keys (Play/Pause, Next, Prev) are always supported automatically."}
        </p>
      </section>

      {/* 5. Current Update & Auto-Updater */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Download size={18} className="text-[var(--accent)]" />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {isVi ? "Bản cập nhật hiện tại" : "Current Update"}
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {isVi ? "Phiên bản hiện tại: v1.0.0" : "Current version: v1.0.0"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {updateStatus === "available" ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void installAvailableUpdate()}
              >
                <Download size={13} />
                <span>
                  {isVi
                    ? `Cập nhật v${availableVersion}`
                    : `Install v${availableVersion}`}
                </span>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void checkForUpdates(false)}
                disabled={
                  updateStatus === "checking" || updateStatus === "downloading"
                }
              >
                <RefreshCw
                  size={13}
                  className={
                    updateStatus === "checking" ||
                    updateStatus === "downloading"
                      ? "animate-spin"
                      : ""
                  }
                />
                <span>
                  {updateStatus === "checking"
                    ? isVi
                      ? "Đang kiểm tra..."
                      : "Checking..."
                    : updateStatus === "downloading"
                      ? isVi
                        ? "Đang tải..."
                        : "Downloading..."
                      : isVi
                        ? "Kiểm tra bản mới"
                        : "Check for updates"}
                </span>
              </Button>
            )}
          </div>
        </div>

        {updateStatus === "up_to_date" ? (
          <p className="inline-flex items-center gap-1.5 text-[12px] text-[var(--status-positive)]">
            <CheckCircle2 size={14} />
            <span>
              {isVi
                ? "Bạn đang dùng phiên bản mới nhất."
                : "You are on the latest version."}
            </span>
          </p>
        ) : null}

        {updateError ? (
          <p className="text-[12px] text-[var(--status-negative)]">
            {updateError}
          </p>
        ) : null}

        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
          <div>
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              {isVi ? "Tự động cập nhật" : "Automatic updates"}
            </p>
            <p className="text-[11.5px] text-[var(--text-secondary)]">
              {isVi
                ? "Tự kiểm tra và thông báo khi có phiên bản mới mỗi lần mở ứng dụng."
                : "Automatically check for new versions whenever Mussy starts."}
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoUpdateEnabled}
            onChange={(e) => setAutoUpdateEnabled(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </label>
      </section>

      {/* 6. Support Author & Open Source */}
      <SupportCard />
    </div>
  );
}
