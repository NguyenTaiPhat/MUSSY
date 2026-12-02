export type AppScreenId = "home" | "player" | "explore" | "settings";

export interface AppScreenItem {
  id: AppScreenId;
  label: { vi: string; en: string };
  title: { vi: string; en: string };
  caption: { vi: string; en: string };
  darkImage: string;
  lightImage?: string;
  ambientDark: string;
  ambientLight: string;
}

export const APP_SCREENS: AppScreenItem[] = [
  {
    id: "home",
    label: { vi: "Trang chủ", en: "Home" },
    title: {
      vi: "Trang chủ đồng bộ YouTube Music & Nền màu động",
      en: "YouTube Music Home & Dynamic Ambient Backdrop",
    },
    caption: {
      vi: "Nghe nhanh bài hát thịnh hành, Nghệ sĩ nổi bật, bảng Đang phát kèm lời đồng bộ và thanh PlayerDock nổi tự đổi tông màu theo ảnh bìa.",
      en: "Quick picks, featured artists, live Now Playing & synced lyrics panel, and a floating PlayerDock adapting softly to album artwork.",
    },
    darkImage: "./screenshots/home-dark.png",
    lightImage: "./screenshots/home-light.png",
    ambientDark: "rgba(220, 58, 42, 0.24)",
    ambientLight: "rgba(232, 85, 39, 0.14)",
  },
  {
    id: "player",
    label: { vi: "Trình phát & Lời", en: "Expanded Player" },
    title: {
      vi: "Trình phát toàn màn hình & Lời bài hát đồng bộ",
      en: "Fullscreen Cinema Player & Synced Lyrics",
    },
    caption: {
      vi: "Không gian nghe nhạc tập trung với ảnh bìa độ phân giải cao, chỉnh lệch lời ±0.5s, chồng âm Crossfade mượt mà và hẹn giờ tắt nhạc.",
      en: "Focused fullscreen listening room with high-resolution artwork, ±0.5s lyric offset tuning, smooth Crossfade, and Sleep Timer.",
    },
    darkImage: "./screenshots/player-dark.png",
    ambientDark: "rgba(214, 48, 40, 0.28)",
    ambientLight: "rgba(214, 48, 40, 0.15)",
  },
  {
    id: "explore",
    label: { vi: "Khám phá", en: "Explore" },
    title: {
      vi: "Khám phá thể loại, tâm trạng & Bảng xếp hạng",
      en: "Genres, Moods & Trending Charts",
    },
    caption: {
      vi: "Duyệt nhanh danh mục thể loại đa dạng từ Lo-Fi Chill, Indie & V-Pop đến Acoustic Việt cùng bảng xếp hạng thịnh hành cập nhật liên tục.",
      en: "Browse curated moods and genres from Lo-Fi Chill and Indie to Acoustic alongside continuously refreshed trending charts.",
    },
    darkImage: "./screenshots/explore-dark.png",
    ambientDark: "rgba(245, 114, 52, 0.22)",
    ambientLight: "rgba(232, 85, 39, 0.13)",
  },
  {
    id: "settings",
    label: { vi: "Cài đặt", en: "Settings" },
    title: {
      vi: "Cài đặt YouTube Music, System Tray & Tối ưu RAM",
      en: "YouTube Music Sync, System Tray & RAM Optimization",
    },
    caption: {
      vi: "Đăng nhập tài khoản Google bảo mật trong Windows Credential Manager, bật ẩn xuống System Tray, khởi động cùng Windows và chuyển Sáng/Tối tức thì.",
      en: "Secure Google sign-in stored locally via Windows Credential Manager, System Tray minimization, autostart, and instant theme/language switches.",
    },
    darkImage: "./screenshots/settings-dark.png",
    ambientDark: "rgba(195, 58, 46, 0.22)",
    ambientLight: "rgba(220, 72, 42, 0.12)",
  },
];
