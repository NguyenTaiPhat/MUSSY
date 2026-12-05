import { useState } from "react";
import {
  CheckCircle2,
  Download,
  Globe,
  Headphones,
  Keyboard,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Music2,
  PictureInPicture2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CircleCheck } from "@/components/ui/CircleCheck";
import { YouTubeMusicLogo } from "@/components/brand/YouTubeMusicLogo";
import { SupportCard } from "@/components/desktop/SupportCard";
import { SPONSORBLOCK_CATEGORY_LABELS } from "@/lib/audio/sponsorblock";
import type { StreamAudioQuality } from "@/lib/desktop/audio-stream-bridge";
import { DEFAULT_HOTKEYS, type HotkeyBindings } from "@/lib/desktop/tauri-bridge";
import {
  ALL_SPONSORBLOCK_CATEGORIES,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";
import { useUIStore } from "@/stores/ui-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function DesktopSettingsPage() {
  const { language, setLanguage } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const audioQuality = useAudioDspStore((s) => s.audioQuality);
  const setAudioQuality = useAudioDspStore((s) => s.setAudioQuality);
  const directAudioEnabled = useAudioDspStore((s) => s.directAudioEnabled);
  const setDirectAudioEnabled = useAudioDspStore(
    (s) => s.setDirectAudioEnabled,
  );
  const preferVideoPlayback = useAudioDspStore((s) => s.preferVideoPlayback);
  const setPreferVideoPlayback = useAudioDspStore(
    (s) => s.setPreferVideoPlayback,
  );
  const eightDEnabled = useAudioDspStore((s) => s.eightDEnabled);
  const setEightDEnabled = useAudioDspStore((s) => s.setEightDEnabled);
  const reverbEnabled = useAudioDspStore((s) => s.reverbEnabled);
  const setReverbEnabled = useAudioDspStore((s) => s.setReverbEnabled);
  const delayEnabled = useAudioDspStore((s) => s.delayEnabled);
  const setDelayEnabled = useAudioDspStore((s) => s.setDelayEnabled);
  const eqEnabled = useAudioDspStore((s) => s.eqEnabled);
  const setEqEnabled = useAudioDspStore((s) => s.setEqEnabled);
  const sponsorBlockEnabled = useAudioDspStore((s) => s.sponsorBlockEnabled);
  const setSponsorBlockEnabled = useAudioDspStore(
    (s) => s.setSponsorBlockEnabled,
  );
  const sponsorBlockCategories = useAudioDspStore(
    (s) => s.sponsorBlockCategories,
  );
  const toggleSponsorBlockCategory = useAudioDspStore(
    (s) => s.toggleSponsorBlockCategory,
  );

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
  const ambientMotionEnabled = useDesktopStore((s) => s.ambientMotionEnabled);
  const setAmbientMotionEnabled = useDesktopStore(
    (s) => s.setAmbientMotionEnabled,
  );
  const discordRpcEnabled = useDesktopStore((s) => s.discordRpcEnabled);
  const setDiscordRpcEnabled = useDesktopStore((s) => s.setDiscordRpcEnabled);
  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const widgetAlwaysOnTop = useDesktopStore((s) => s.widgetAlwaysOnTop);
  const setWidgetAlwaysOnTop = useDesktopStore((s) => s.setWidgetAlwaysOnTop);
  const toggleWidget = useDesktopStore((s) => s.toggleWidget);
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
            ? "Quản lý đồng bộ YouTube Music, Desktop Widget, phím tắt toàn cục và cập nhật tự động."
            : "Manage YouTube Music sync, Desktop Widget, global hotkeys, and auto-updates."}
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
          <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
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
            <CircleCheck
              checked={closeToTray}
              onChange={(checked) => setCloseToTray(checked)}
            />
          </label>

          <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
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
            <CircleCheck
              checked={startWithWindows}
              onChange={(checked) => void setStartWithWindows(checked)}
            />
          </label>

          <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi
                  ? "Chuyển động nền màu theo nhạc"
                  : "Dynamic background motion"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Cho mảng màu ảnh bìa trôi nhẹ khi phát nhạc, tự dừng khi tạm dừng hoặc ẩn xuống khay để tiết kiệm GPU."
                  : "Gently drift album art colors while playing; auto-pauses when paused or hidden to save GPU."}
              </p>
            </div>
            <CircleCheck
              checked={ambientMotionEnabled}
              onChange={(checked) => setAmbientMotionEnabled(checked)}
            />
          </label>

          <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Discord Rich Presence
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Hiển thị bài hát đang nghe kèm ảnh bìa và thời gian phát trên hồ sơ Discord của bạn."
                  : "Show your currently playing track, artwork, and progress on your Discord profile."}
              </p>
            </div>
            <CircleCheck
              checked={discordRpcEnabled}
              onChange={(checked) => setDiscordRpcEnabled(checked)}
            />
          </label>

          {/* Separate Animated Theme Row (Sun / Moon icons) */}
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi ? "Giao diện" : "Appearance"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {theme === "dark"
                  ? isVi
                    ? "Chế độ Tối"
                    : "Dark Mode"
                  : isVi
                    ? "Chế độ Sáng"
                    : "Light Mode"}
              </p>
            </div>

            <div
              role="group"
              aria-label={isVi ? "Chuyển chế độ sáng tối" : "Switch theme"}
              className="relative grid h-9 w-[88px] grid-cols-2 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/80 p-1"
            >
              {/* Animated sliding thumb */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1 h-7 w-[38px] rounded-full bg-[var(--bg-card)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform:
                    theme === "dark" ? "translateX(40px)" : "translateX(0px)",
                }}
              />
              <button
                type="button"
                aria-label={isVi ? "Chế độ Sáng" : "Light Mode"}
                title={isVi ? "Chế độ Sáng" : "Light Mode"}
                onClick={() => setTheme("light")}
                className="relative z-10 flex h-7 w-full cursor-pointer items-center justify-center rounded-full transition-colors"
              >
                <Sun
                  size={15}
                  className={
                    theme === "light"
                      ? "rotate-0 scale-110 text-[#ff6b3d] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                      : "-rotate-45 scale-90 text-[var(--text-muted)] transition-all duration-300"
                  }
                />
              </button>
              <button
                type="button"
                aria-label={isVi ? "Chế độ Tối" : "Dark Mode"}
                title={isVi ? "Chế độ Tối" : "Dark Mode"}
                onClick={() => setTheme("dark")}
                className="relative z-10 flex h-7 w-full cursor-pointer items-center justify-center rounded-full transition-colors"
              >
                <Moon
                  size={15}
                  className={
                    theme === "dark"
                      ? "rotate-0 scale-110 text-[#ff6b3d] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                      : "rotate-45 scale-90 text-[var(--text-muted)] transition-all duration-300"
                  }
                />
              </button>
            </div>
          </div>

          {/* Separate Animated Language Row (VI / EN sliding pill) */}
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Globe size={16} className="text-[var(--text-muted)]" />
              <div>
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  {isVi ? "Ngôn ngữ" : "Language"}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)]">
                  {isVi ? "Tiếng Việt" : "English"}
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label={isVi ? "Chuyển ngôn ngữ" : "Switch language"}
              className="relative grid h-9 w-[88px] grid-cols-2 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/80 p-1"
            >
              {/* Animated sliding thumb */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1 h-7 w-[38px] rounded-full bg-[var(--bg-card)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform:
                    language === "en" ? "translateX(40px)" : "translateX(0px)",
                }}
              />
              <button
                type="button"
                aria-label="Tiếng Việt"
                title="Tiếng Việt"
                onClick={() => setLanguage("vi")}
                className="relative z-10 flex h-7 w-full cursor-pointer items-center justify-center rounded-full text-[11.5px] font-bold tracking-wide transition-all duration-300"
              >
                <span
                  className={
                    language === "vi"
                      ? "scale-105 text-[#ff6b3d] transition-transform duration-300"
                      : "scale-95 text-[var(--text-muted)] transition-transform duration-300"
                  }
                >
                  VI
                </span>
              </button>
              <button
                type="button"
                aria-label="English"
                title="English"
                onClick={() => setLanguage("en")}
                className="relative z-10 flex h-7 w-full cursor-pointer items-center justify-center rounded-full text-[11.5px] font-bold tracking-wide transition-all duration-300"
              >
                <span
                  className={
                    language === "en"
                      ? "scale-105 text-[#ff6b3d] transition-transform duration-300"
                      : "scale-95 text-[var(--text-muted)] transition-transform duration-300"
                  }
                >
                  EN
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Desktop Widget */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <PictureInPicture2 size={18} className="text-[var(--accent)]" />
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Desktop Widget
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {isVi
                  ? "Trình phát thu gọn nổi trên màn hình kèm lời bài hát và 3 kiểu giao diện."
                  : "Floating mini-player with live lyrics and 3 switchable layouts."}
              </p>
            </div>
          </div>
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

        <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
          <span>{isVi ? "Luôn nổi trên cửa sổ khác" : "Always on top"}</span>
          <CircleCheck
            checked={widgetAlwaysOnTop}
            onChange={(checked) => setWidgetAlwaysOnTop(checked)}
          />
        </label>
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
              {isVi ? "Phiên bản hiện tại: v1.0.21" : "Current version: v1.0.21"}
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

        <label className="group flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/35">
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
          <CircleCheck
            checked={autoUpdateEnabled}
            onChange={(checked) => setAutoUpdateEnabled(checked)}
          />
        </label>
      </section>

      {/* 5B. Audio Quality, 8D DSP & SponsorBlock */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-2.5">
          <Headphones size={16} className="text-[var(--accent)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {isVi
              ? "Âm thanh, Hiệu ứng 8D & SponsorBlock"
              : "Audio Quality, 8D DSP & SponsorBlock"}
          </h2>
        </div>

        <div className="space-y-2">
          <p className="text-[12.5px] font-medium text-[var(--text-secondary)]">
            {isVi
              ? "Chất lượng phát trực tuyến (YouTube Music)"
              : "Streaming Audio Quality (YouTube Music)"}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { id: "low", label: "Low · 66k Opus" },
                { id: "medium", label: "Med · 129k Opus" },
                { id: "high_opus", label: "High · 256k Opus" },
                { id: "high_aac", label: "High · 256k AAC" },
              ] as Array<{ id: StreamAudioQuality; label: string }>
            ).map((opt) => (
              <Button
                key={opt.id}
                variant={audioQuality === opt.id ? "primary" : "secondary"}
                size="sm"
                onClick={() => setAudioQuality(opt.id)}
              >
                <span>{opt.label}</span>
              </Button>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            {isVi
              ? "Luồng 256 kbps tự động dùng cookies YouTube Music Premium nếu bạn đã đồng bộ tài khoản, hoặc chọn bit-rate cao nhất khả dụng."
              : "256 kbps streams use synced YouTube Music Premium cookies when available, falling back smoothly to best available quality."}
          </p>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-secondary)]">
            <SlidersHorizontal size={13} />
            <span>
              {isVi
                ? "Bật nhanh hiệu ứng (Điều chỉnh chi tiết tại Studio Âm thanh dưới thanh phát)"
                : "Quick DSP Toggles (Fine-tune in Sound Studio from the player dock)"}
            </span>
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              {
                label: isVi ? "Bộ chỉnh âm 10 dải tần (EQ)" : "10-Band EQ",
                checked: eqEnabled,
                onChange: setEqEnabled,
              },
              {
                label: isVi ? "8D Audio (Xoay 360°)" : "8D Audio Rotation",
                checked: eightDEnabled,
                onChange: setEightDEnabled,
              },
              {
                label: isVi ? "Độ vang (Convolution Reverb)" : "Convolution Reverb",
                checked: reverbEnabled,
                onChange: setReverbEnabled,
              },
              {
                label: isVi ? "Độ trễ (Delay / Echo)" : "Delay / Echo",
                checked: delayEnabled,
                onChange: setDelayEnabled,
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 hover:bg-[var(--bg-raised)]/35"
              >
                <span className="text-[13px] font-medium text-[var(--text-primary)]">
                  {item.label}
                </span>
                <CircleCheck checked={item.checked} onChange={item.onChange} />
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 hover:bg-[var(--bg-raised)]/35">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi
                  ? "Ưu tiên luồng Audio trực tiếp (Bật DSP & phát nền mượt)"
                  : "Direct Audio Streaming (Enables DSP & seamless background play)"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Tự động quay về trình phát IFrame nếu luồng trực tiếp không khả dụng."
                  : "Automatically falls back to YouTube IFrame when direct streams are unavailable."}
              </p>
            </div>
            <CircleCheck
              checked={directAudioEnabled}
              onChange={(checked) => setDirectAudioEnabled(checked)}
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 hover:bg-[var(--bg-raised)]/35">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {isVi
                  ? "Phát Video / MV nếu có thay vì chỉ âm thanh"
                  : "Prefer Video / MV instead of audio-only"}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Bật nếu muốn xem MV qua trình phát YouTube nhúng."
                  : "Uses embedded YouTube Video playback instead of audio proxy."}
              </p>
            </div>
            <CircleCheck
              checked={preferVideoPlayback}
              onChange={(checked) => setPreferVideoPlayback(checked)}
            />
          </label>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] px-3.5 py-2.5 hover:bg-[var(--bg-raised)]/35">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={16} className="mt-0.5 text-[var(--accent)]" />
              <div>
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  {isVi ? "Bật SponsorBlock" : "Enable SponsorBlock"}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)]">
                  {isVi
                    ? "Tự động bỏ qua các đoạn tài trợ, intro, outro hoặc ngoài âm nhạc trên YouTube."
                    : "Automatically skip sponsor segments, intros, outros, and non-music sections."}
                </p>
              </div>
            </div>
            <CircleCheck
              checked={sponsorBlockEnabled}
              onChange={(checked) => setSponsorBlockEnabled(checked)}
            />
          </label>

          {sponsorBlockEnabled ? (
            <div className="space-y-2 pt-1">
              <p className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                {isVi
                  ? "Phân đoạn tự động bỏ qua"
                  : "Segments to auto-skip"}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ALL_SPONSORBLOCK_CATEGORIES.map((cat) => {
                  const active = sponsorBlockCategories.includes(cat);
                  const label =
                    SPONSORBLOCK_CATEGORY_LABELS[cat]?.[isVi ? "vi" : "en"] ?? cat;
                  return (
                    <label
                      key={cat}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]/20 px-3.5 py-2.5 transition-colors hover:border-[color-mix(in_srgb,var(--text-muted)_26%,transparent)] hover:bg-[var(--bg-raised)]/40"
                    >
                      <span
                        className={`text-[12.5px] font-medium ${
                          active
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {label}
                      </span>
                      <CircleCheck
                        size="sm"
                        checked={active}
                        onChange={() => toggleSponsorBlockCategory(cat)}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 6. Support Author & Open Source */}
      <SupportCard />
    </div>
  );
}
