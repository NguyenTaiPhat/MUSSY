export type DesktopScreenId = "home" | "player" | "explore" | "settings";
export type MobileScreenId =
  | "mobile-home"
  | "mobile-explore"
  | "mobile-player"
  | "mobile-lyrics"
  | "mobile-studio";
export type AppScreenId = DesktopScreenId | MobileScreenId;

export interface AppScreenItem {
  id: AppScreenId;
  platform: "desktop" | "mobile";
  label: { vi: string; en: string };
  title: { vi: string; en: string };
  caption: { vi: string; en: string };
  darkImage: string;
  lightImage: string;
  ambientDark: string;
  ambientLight: string;
}

export function getScreenImage(screen: AppScreenItem, mode: "dark" | "light"): string {
  return mode === "light" ? screen.lightImage : screen.darkImage;
}

export const APP_SCREENS: AppScreenItem[] = [
  {
    id: "home",
    platform: "desktop",
    label: { vi: "Trang chủ", en: "Home" },
    title: {
      vi: "Trang chủ đồng bộ YouTube Music & Nền động Aurora (v1.0.34)",
      en: "YouTube Music Home & Live Aurora Backdrop (v1.0.34)",
    },
    caption: {
      vi: "Nghe nhanh bài hát thịnh hành, Nghệ sĩ nổi bật, nền động cực quang mượt trên GPU và thanh PlayerDock nổi tự đổi tông màu theo ảnh bìa.",
      en: "Quick picks, featured artists, GPU-composited live aurora ambient motion, and a floating PlayerDock adapting softly to album artwork.",
    },
    darkImage: "./screenshots/home-dark.png",
    lightImage: "./screenshots/home-light.png",
    ambientDark: "rgba(220, 58, 42, 0.24)",
    ambientLight: "rgba(217, 77, 34, 0.11)",
  },
  {
    id: "player",
    platform: "desktop",
    label: { vi: "Trình phát & Lời", en: "Expanded Player" },
    title: {
      vi: "Trình phát toàn màn hình & Lời bài hát đồng bộ",
      en: "Fullscreen Cinema Player & Synced Lyrics",
    },
    caption: {
      vi: "Không gian nghe nhạc tập trung với nền động cực quang, ảnh bìa sắc nét, lời đồng bộ 60fps kèm chỉnh lệch ±0.5s, Crossfade và Sound Studio.",
      en: "Focused fullscreen listening room with live aurora lighting, crisp artwork, 60fps synced lyrics with ±0.5s offset tuning, Crossfade, and Sound Studio.",
    },
    darkImage: "./screenshots/player-dark.png",
    lightImage: "./screenshots/player-light.png",
    ambientDark: "rgba(214, 48, 40, 0.28)",
    ambientLight: "rgba(214, 72, 68, 0.12)",
  },
  {
    id: "explore",
    platform: "desktop",
    label: { vi: "Khám phá", en: "Explore" },
    title: {
      vi: "Khám phá thể loại, tâm trạng & Bảng xếp hạng",
      en: "Genres, Moods & Trending Charts",
    },
    caption: {
      vi: "Duyệt nhanh danh mục thể loại từ Nhạc Thư Giãn, Lo-Fi Chill, Indie & V-Pop đến Acoustic Việt cùng Bảng xếp hạng thịnh hành cập nhật liên tục.",
      en: "Browse curated moods and genres from Chill and Lo-Fi to Indie & Acoustic alongside continuously refreshed trending charts.",
    },
    darkImage: "./screenshots/explore-dark.png",
    lightImage: "./screenshots/explore-light.png",
    ambientDark: "rgba(245, 114, 52, 0.22)",
    ambientLight: "rgba(217, 77, 34, 0.10)",
  },
  {
    id: "settings",
    platform: "desktop",
    label: { vi: "Widget & Cài đặt", en: "Widgets & Settings" },
    title: {
      vi: "4 kiểu Desktop Widget tràn viền & Cài đặt 2 cột",
      en: "4 Full-Bleed Desktop Widgets & 2-Column Settings",
    },
    caption: {
      vi: "Chọn trực quan 4 kiểu Desktop Widget ảnh bìa tràn viền (Tràn viền, Ngang, Lời nhạc, Thanh gọn), phím tắt toàn cục, System Tray và tùy chỉnh kính mờ.",
      en: "Visual picker for 4 full-bleed artwork Desktop Widget presets (Poster, Cinema, Lyrics, Pill), global hotkeys, System Tray, and glass controls.",
    },
    darkImage: "./screenshots/settings-dark.png",
    lightImage: "./screenshots/settings-light.png",
    ambientDark: "rgba(195, 58, 46, 0.22)",
    ambientLight: "rgba(217, 77, 34, 0.10)",
  },
];

export const MOBILE_SCREENS: AppScreenItem[] = [
  {
    id: "mobile-home",
    platform: "mobile",
    label: { vi: "Trang chủ", en: "Home" },
    title: {
      vi: "Mussy Android — Nghe nhanh cá nhân hóa & Nền kính mờ",
      en: "Mussy Android — Personalized Quick Picks & Frosted Glass",
    },
    caption: {
      vi: "Tự động sắp xếp 8 bài Nghe nhanh theo gu nghệ sĩ & thể loại bạn chọn lần đầu, chuyển trang lướt ngang mượt mà và MiniPlayerDock nổi.",
      en: "Auto-arranged 2×4 Quick Picks tailored from your onboarding taste profile, smooth horizontal slide transitions, and a floating glass MiniPlayerDock.",
    },
    darkImage: "./screenshots/mobile-home-dark.png",
    lightImage: "./screenshots/mobile-home-light.png",
    ambientDark: "rgba(238, 104, 56, 0.25)",
    ambientLight: "rgba(217, 77, 34, 0.11)",
  },
  {
    id: "mobile-explore",
    platform: "mobile",
    label: { vi: "Thể loại bay", en: "Floating Genres" },
    title: {
      vi: "Mussy Android — Thẻ thể loại 3 ảnh bìa bay bồng đa tầng",
      en: "Mussy Android — Multi-Layer Floating Cover Genre Cards",
    },
    caption: {
      vi: "12 chủ đề âm nhạc sống động với bộ 3 ảnh bìa nghiêng bay nhẹ trên GPU cùng Bảng xếp hạng Việt Nam và Quốc tế cập nhật trực tiếp.",
      en: "12 vibrant music moods with 3 staggered GPU-animated floating album covers paired with live Vietnamese and global charts.",
    },
    darkImage: "./screenshots/mobile-explore-dark.png",
    lightImage: "./screenshots/mobile-explore-light.png",
    ambientDark: "rgba(245, 114, 52, 0.26)",
    ambientLight: "rgba(217, 77, 34, 0.11)",
  },
  {
    id: "mobile-player",
    platform: "mobile",
    label: { vi: "Trình phát", en: "Now Playing" },
    title: {
      vi: "Mussy Android — Trình phát mở rộng, OPUS & Đổi thẻ cuối bài",
      en: "Mussy Android — Cinema Player, OPUS Stream & End-of-Track Swap",
    },
    caption: {
      vi: "Nền ambient thích ứng theo ảnh bìa, nguồn phát OPUS chất lượng cao, hiệu ứng 2 thẻ tự trao đổi mượt mà ở 5 giây cuối cùng điều khiển cử chỉ.",
      en: "Artwork-reactive ambient backdrop, high-efficiency OPUS audio, seamless 2-card auto-exchange handoff in the final 5 seconds, and gesture controls.",
    },
    darkImage: "./screenshots/mobile-player-dark.png",
    lightImage: "./screenshots/mobile-player-light.png",
    ambientDark: "rgba(218, 52, 48, 0.28)",
    ambientLight: "rgba(214, 72, 68, 0.12)",
  },
  {
    id: "mobile-lyrics",
    platform: "mobile",
    label: { vi: "Lời đồng bộ", en: "Synced Lyrics" },
    title: {
      vi: "Mussy Android — Lời bài hát đồng bộ LRCLIB tự cuộn từng câu",
      en: "Mussy Android — Auto-Scrolling LRCLIB Synced Lyrics",
    },
    caption: {
      vi: "Tự động trượt theo nhịp từng câu hát, chạm vào câu bất kỳ để tua tới đúng đoạn và hỗ trợ chỉnh lệch thời gian ±0.5s.",
      en: "Smoothly follows every sung line automatically, tap any lyric line to jump straight to that timestamp, and fine-tune timing by ±0.5s.",
    },
    darkImage: "./screenshots/mobile-lyrics-dark.png",
    lightImage: "./screenshots/mobile-lyrics-light.png",
    ambientDark: "rgba(186, 118, 72, 0.24)",
    ambientLight: "rgba(186, 118, 72, 0.11)",
  },
  {
    id: "mobile-studio",
    platform: "mobile",
    label: { vi: "Sound Studio", en: "Sound Studio" },
    title: {
      vi: "Mussy Android — Sound Studio DSP 32-bit, Stereo Delay & EQ",
      en: "Mussy Android — 32-Bit Sound Studio DSP, Stereo Delay & EQ",
    },
    caption: {
      vi: "Núm xoay xúc giác trực quan cho Độ vang Reverb, Stereo Delay, Tăng Bass, EQ 5 băng tần và Crossfade chuyển bài không ngắt quãng.",
      en: "Tactile rotary knobs for Reverb, Stereo Delay, Bass Boost, 5-band Equalizer, and gapless Crossfade built natively on Android Media3.",
    },
    darkImage: "./screenshots/mobile-studio-dark.png",
    lightImage: "./screenshots/mobile-studio-light.png",
    ambientDark: "rgba(255, 107, 61, 0.24)",
    ambientLight: "rgba(217, 77, 34, 0.11)",
  },
];

export const ALL_SCREENS: AppScreenItem[] = [...APP_SCREENS, ...MOBILE_SCREENS];
