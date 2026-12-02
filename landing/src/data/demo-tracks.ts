export interface SyncedLyricLine {
  timeSec: number;
  vi: string;
  en: string;
}

export interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  audioUrl: string;
  coverUrl: string;
  accentHex: string;
  ambientDark: string;
  ambientLight: string;
  bpm: number;
  lyrics: SyncedLyricLine[];
}

export const DEMO_TRACKS: DemoTrack[] = [
  {
    id: "rain-on-vinyl",
    title: "Rain on Vinyl",
    artist: "Mussy Studio Sessions",
    album: "Late Night Graphite",
    durationSec: 12,
    audioUrl: "./audio/rain-on-vinyl.wav",
    coverUrl: "./images/cover-nocturne.svg",
    accentHex: "#FF6B3D",
    ambientDark: "rgba(255, 107, 61, 0.22)",
    ambientLight: "rgba(232, 85, 39, 0.14)",
    bpm: 84,
    lyrics: [
      {
        timeSec: 0,
        vi: "Mưa rơi nhẹ qua khung cửa kính phòng thu đêm khuya",
        en: "Soft rain brushes past the late-night studio glass",
      },
      {
        timeSec: 3,
        vi: "Kim đĩa than xoay chậm rãi giữa khoảng lặng thuần khiết",
        en: "A vinyl needle turns slowly through crisp, unhurried silence",
      },
      {
        timeSec: 6,
        vi: "Từng dải âm ấm áp lan tỏa theo sắc màu ảnh bìa",
        en: "Warm harmonics bloom along the shifting album glow",
      },
      {
        timeSec: 9,
        vi: "Không quảng cáo, không nặng máy — chỉ còn bạn và giai điệu",
        en: "Zero clutter, featherlight — just you and the melody",
      },
    ],
  },
  {
    id: "amber-arp",
    title: "Amber Arp",
    artist: "Nocturne Collective",
    album: "Analog Horizons",
    durationSec: 14,
    audioUrl: "./audio/amber-arp.wav",
    coverUrl: "./images/cover-atelier.svg",
    accentHex: "#F59E0B",
    ambientDark: "rgba(245, 158, 11, 0.22)",
    ambientLight: "rgba(217, 119, 6, 0.14)",
    bpm: 108,
    lyrics: [
      {
        timeSec: 0,
        vi: "Ánh hổ phách trượt dọc trên bàn trộn âm thanh analog",
        en: "Amber light glides across the analog mastering console",
      },
      {
        timeSec: 3.5,
        vi: "Hợp âm rải đều nhịp như ánh đèn phố lúc nửa đêm",
        en: "Steady arpeggios trace city reflections after midnight",
      },
      {
        timeSec: 7,
        vi: "Ghim chiếc Widget gọn gàng ở góc màn hình làm việc",
        en: "Pin a featherlight widget quietly in the corner of your screen",
      },
      {
        timeSec: 10.5,
        vi: "Mọi chuyển động đều mượt mà ở từng khung hình",
        en: "Every transition flows effortlessly at native speed",
      },
    ],
  },
  {
    id: "night-master",
    title: "Night Master",
    artist: "Tai Phat Lab",
    album: "Silent Desk",
    durationSec: 15,
    audioUrl: "./audio/night-master.wav",
    coverUrl: "./images/cover-harbor.svg",
    accentHex: "#38BDF8",
    ambientDark: "rgba(56, 189, 248, 0.21)",
    ambientLight: "rgba(14, 165, 233, 0.13)",
    bpm: 96,
    lyrics: [
      {
        timeSec: 0,
        vi: "Thu gọn xuống System Tray để giữ trọn sự tập trung",
        en: "Minimize cleanly to the System Tray and stay in deep focus",
      },
      {
        timeSec: 3.8,
        vi: "Đồng bộ hai chiều với thư viện YouTube Music quen thuộc",
        en: "Two-way sync keeps your entire YouTube Music library close",
      },
      {
        timeSec: 7.5,
        vi: "Một chạm phím tắt toàn cục chuyển ngay sang khúc nhạc mới",
        en: "One global hotkey shifts the mood without leaving your window",
      },
      {
        timeSec: 11.2,
        vi: "Nhẹ nhàng như một công cụ thủ công sinh ra cho Windows",
        en: "Quietly crafted as a native instrument built for Windows",
      },
    ],
  },
  {
    id: "solstice-bloom",
    title: "Solstice Bloom",
    artist: "Glass & Tape",
    album: "Daylight Editions",
    durationSec: 14,
    audioUrl: "./audio/solstice-bloom.wav",
    coverUrl: "./images/cover-solstice.svg",
    accentHex: "#34D399",
    ambientDark: "rgba(52, 211, 153, 0.20)",
    ambientLight: "rgba(16, 185, 129, 0.13)",
    bpm: 92,
    lyrics: [
      {
        timeSec: 0,
        vi: "Bình minh lên, giao diện Sáng mở ra đầy thanh thoát",
        en: "Daybreak arrives and Light Mode opens with quiet clarity",
      },
      {
        timeSec: 3.5,
        vi: "Từng dòng lời xuyên chuột lơ lửng không che khuất tầm nhìn",
        en: "Click-through lyrics float effortlessly without blocking a click",
      },
      {
        timeSec: 7,
        vi: "Mussy tự động kiểm tra bản mới an toàn qua chữ ký số",
        en: "Signed auto-updates keep every build fresh and verified",
      },
      {
        timeSec: 10.5,
        vi: "Âm nhạc đồng hành cùng mọi dòng code và ý tưởng sáng tạo",
        en: "Music tuned to accompany every line of code and creative spark",
      },
    ],
  },
];
