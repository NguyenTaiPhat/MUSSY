export type ChangelogCategory = "feature" | "ui" | "fix" | "system";

export interface LocalizedCopy {
  vi: string;
  en: string;
}

export interface AppChangelogItem {
  category: ChangelogCategory;
  text: LocalizedCopy;
}

export interface AppChangelogEntry {
  version: string;
  tag: string;
  date: string;
  title: LocalizedCopy;
  summary: LocalizedCopy;
  highlights: LocalizedCopy[];
  changes: AppChangelogItem[];
}

import {
  CHANGELOG_SEEN_STORAGE_KEY,
  CURRENT_APP_TAG,
  CURRENT_APP_VERSION,
  parseUpdateNotesLines,
} from "@/data/app-version";

export {
  CHANGELOG_SEEN_STORAGE_KEY,
  CURRENT_APP_TAG,
  CURRENT_APP_VERSION,
  parseUpdateNotesLines,
};

/**
 * Curated bilingual in-app release ledger for Mussy Desktop.
 * Newest version first so both "What's New" after auto-update and the Settings Changelog modal stay in sync.
 */
export const APP_CHANGELOG: AppChangelogEntry[] = [
  {
    version: "1.0.38",
    tag: "v1.0.38",
    date: "2027-01-02",
    title: {
      vi: "Gợi ý phát ngay theo gu cá nhân (3 bước), Sóng nhạc nút Play & Hiệu ứng chuyển bài mượt",
      en: "Personalized Quick Play (3-Step Taste Picker), Wave Play Loader & Smooth Track Transitions",
    },
    summary: {
      vi: "Đưa hệ thống Chọn gu âm nhạc 3 bước (Nghệ sĩ → 12 Thể loại → 3–5 bài hát tủ) lên Mussy Desktop để tự sắp xếp mục Nghe nhanh, Gợi ý phát ngay, Nghệ sĩ hợp gu và Thể loại hoàn toàn theo sở thích cá nhân thay vì ngẫu nhiên; đồng thời nâng cấp hiệu ứng chuyển bài với Breathing Cover, tách pha chữ 45ms/85ms, chuyển lời bài hát mượt và thay vòng xoay tải nút Play bằng sóng nhạc 3 thanh giống điện thoại.",
      en: "Brings the 3-step Taste Picker (Artists → 12 Genres → 3–5 favorite tracks) to Mussy Desktop so Quick Picks, Quick Play, Artists, and Genres are sequenced strictly from personal taste instead of random order, paired with Breathing Cover, 45ms/85ms staggered metadata, smooth lyrics track transitions, and a 3-bar audio wave Play loader matching Android.",
    },
    highlights: [
      {
        vi: "Chọn gu âm nhạc 3 bước & Gợi ý phát ngay chuẩn gu (không lấy ngẫu nhiên): tự tìm và xếp hạng theo nghệ sĩ, thể loại và 3–5 bài hát yêu thích (có chống trùng nghệ sĩ liền kề) trên cả Trang chủ, Tìm kiếm và Khám phá",
        en: "3-Step Taste Picker & personalized Quick Play (never random): ranks and sequences tracks strictly from your favorite artists, genres, and 3–5 go-to songs across Home, Search, and Explore",
      },
      {
        vi: "Sóng nhạc 3 thanh (MussyWaveLoader) thay vòng xoay tải ở toàn bộ nút Play trên Thanh phát, Trình phát đầy đủ, Widget nổi và Lời bài hát — kèm nút Play/Pause đổi bo góc mềm giữa hình tròn ↔ squircle",
        en: "3-bar equalizer wave loader (MussyWaveLoader) replaces spinning circles on every Play button across PlayerDock, ExpandedPlayer, Desktop Widgets & Lyrics, plus smooth circle ↔ squircle Play morphing",
      },
      {
        vi: "Hiệu ứng chuyển bài & chuyển lời mượt hơn: ảnh bìa thu gọn mềm khi Pause và bật nổi khi Play (Breathing Cover), tách pha chữ Bìa 0ms → Tiêu đề 45ms → Nghệ sĩ 85ms, thanh tua giãn dày Elastic Scrubber, và lời bài hát cũ mờ tan lên trên khi sang bài mới",
        en: "Fluid track & lyrics transitions: Breathing Cover on Pause/Play, choreographed 0ms/45ms/85ms metadata stagger, Elastic Scrubber expansion, and outgoing lyrics dissolving smoothly upward on track switch",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm hệ thống sở thích cá nhân trên Desktop (taste-profile.ts + TasteOnboardingModal.tsx + user-library-store.ts + DesktopSyncBridge.tsx): chọn nghệ sĩ (có tìm trực tiếp), 12 thể loại và 3–5 bài tủ, tự nạp ứng viên YouTube Music theo gu và xếp hạng tất định cho Nghe nhanh (HomeView) và Gợi ý phát ngay / Nghệ sĩ hợp gu / Thể loại (SearchExperience + ExploreView).",
          en: "Added Desktop Personal Taste system (taste-profile.ts + TasteOnboardingModal.tsx + user-library-store.ts + DesktopSyncBridge.tsx): 3-step picker for artists (with live search), 12 genres, and 3–5 favorite tracks, automatically warming tailored YouTube Music candidates to rank Home Quick Picks, Search Quick Play, Artists & Genres.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thêm sóng nhạc 3 thanh MussyWaveLoader thay toàn bộ vòng xoay tròn ở nút Play (PlayerDock mobile/desktop, ExpandedPlayer, WidgetPage, LyricsPanelView), kèm morph bo góc tròn ↔ squircle và Elastic Scrubber giãn dày mượt kèm highlight thời gian.",
          en: "Added 3-bar MussyWaveLoader replacing circular spinners on all Play buttons (PlayerDock, ExpandedPlayer, WidgetPage, LyricsPanelView), paired with circle ↔ squircle morphing and an Elastic Scrubber with highlighted active timestamp.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp chuyển động trình phát & lời bài hát (ExpandedPlayer.tsx + LyricsPanelView.tsx + globals.css): hiệu ứng Breathing Cover khi Pause/Play, tách pha chữ 45ms/85ms và chuyển lời bài hát mượt (lời bài cũ mờ tan lên trên, lời bài mới trồi từ dưới lên, tôn trọng reduce-motion).",
          en: "Upgraded player & lyrics motion (ExpandedPlayer.tsx + LyricsPanelView.tsx + globals.css): Breathing Cover scale on Pause/Play, 45ms/85ms choreographed metadata stagger, and directional lyrics fade-up / rise-in transitions honoring reduce-motion.",
        },
      },
    ],
  },
  {
    version: "1.0.37",
    tag: "v1.0.37",
    date: "2027-01-02",
    title: {
      vi: "Nhấn giữ lời khóa nhịp 1 chạm, Trang Nghệ sĩ nhẹ hơn (Tải thêm) & Bấm nghệ sĩ ft.",
      en: "1-Tap Hold Lyric Beat Lock, Lighter Artist Pagination & Clickable Feat. Artists",
    },
    summary: {
      vi: "Mang tính năng nhấn giữ câu lời khóa nhịp 1 chạm chuẩn 0.05s từ Android lên Mussy Desktop, tối ưu trang Nghệ sĩ chỉ tải trước 8 bài kèm nút Tải thêm cho nhẹ máy và cho phép bấm trực tiếp vào bất kỳ nghệ sĩ feat nào trên bài hát để mở trang của họ.",
      en: "Brings Android's 0.05s 1-Tap Hold Anchor Sync for lyrics to Mussy Desktop, lightens Artist pages to load 8 tracks upfront with Load more / Show less, and makes every featured (ft.) artist directly clickable across titles, track rows, players, queue, and context menus.",
    },
    highlights: [
      {
        vi: "Nhấn giữ câu lời đang hát (420ms) hoặc chuột phải để khớp nhịp lời 1 chạm chuẩn 0.05s (kèm thẻ xác nhận nổi + phím Enter/Esc + thanh phản hồi mượt), đồng bộ 1:1 với Mini Lyrics và Mussy Android",
        en: "Hold any lyric line (420ms) or right-click to lock the beat at 0.05s precision (live confirmation card + Enter/Esc shortcuts), synced 1:1 with Mini Lyrics and Mussy Android",
      },
      {
        vi: "Trang Nghệ sĩ gọn nhẹ & dễ duyệt hơn: chỉ hiển thị trước 8 bài hát kèm nút Tải thêm (+12 bài/lần) và Thu gọn, giúp giảm tải DOM và cuộn nhanh xuống Đĩa đơn, Album, Nghệ sĩ tương tự",
        en: "Lighter Artist pages: renders the first 8 tracks upfront with Load more (+12) and Show less controls, reducing DOM weight and letting you reach Singles, Albums & Related Artists faster",
      },
      {
        vi: "Bấm thẳng nghệ sĩ ft. trên bài hát: tự nhận diện nghệ sĩ kết hợp trong cả tên bài hát lẫn dòng nghệ sĩ (TrackRow, TrackCard, Player, Hàng chờ & menu chuột phải) — bấm vào tên nghệ sĩ feat là mở ngay trang của họ",
        en: "Clickable feat. artists everywhere: parses guest artists in both song titles and artist credits across TrackRow, TrackCard, Players, Queue, and the right-click menu to open their profile in one click",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm khóa nhịp lời 1 chạm trên Desktop (LyricsPanelView.tsx + lrc-parser.ts + user-library-store.ts): nhấn giữ 420ms có thanh tiến trình mượt (không tua nhầm khi thả) hoặc chuột phải để mở thẻ Khớp ngay, tính độ lệch bước 0.05s trong phạm vi [-45s, +45s] khớp 1:1 với Android.",
          en: "Added 1-Tap Anchor Sync on Desktop (LyricsPanelView.tsx + lrc-parser.ts + user-library-store.ts): 420ms press-and-hold with smooth sweep feedback (never triggers accidental seek) or right-click opens the live Lock card with 0.05s precision in [-45s, +45s], matching Android 1:1.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tối ưu phân trang trang Nghệ sĩ (ArtistView.tsx): giảm số bài hiển thị ban đầu từ 30 xuống 8 bài, bấm Tải thêm (+12 · còn X bài) để mở dần từng đợt và bổ sung nút Thu gọn.",
          en: "Optimized ArtistView track pagination: lowers initial rendered tracks from 30 to 8, with incremental Load more (+12) and Show less controls while keeping full filtered playback queues intact.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Nâng cấp phân tách nghệ sĩ feat (artist-credits.ts + TrackTitleWithFeat + ArtistCredits): bấm trực tiếp từng nghệ sĩ ft. ngay trong tên bài hát và dòng nghệ sĩ trên TrackRow, TrackCard, ExpandedPlayer, PlayerDock, RightPanel, QueuePanelView và liệt kê đủ nghệ sĩ chính + nghệ sĩ feat trong menu chuột phải.",
          en: "Upgraded featured artist navigation (artist-credits.ts + TrackTitleWithFeat + ArtistCredits): individually clickable ft. artists inside both titles and subtitles across TrackRow, TrackCard, ExpandedPlayer, PlayerDock, RightPanel, QueuePanelView, plus dedicated Artist & Feat. artist items in TrackContextMenu.",
        },
      },
    ],
  },
  {
    version: "1.0.36",
    tag: "v1.0.36",
    date: "2027-01-01",
    title: {
      vi: "Mussy Connect — Nhập mã PIN 6 số không cần IP & Phát tiếp nhạc tức thời 2 chiều với Android",
      en: "Mussy Connect — Zero-IP 6-Digit PIN Pairing & Instant Two-Way Playback Handoff with Android",
    },
    summary: {
      vi: "Nâng cấp hoàn toàn kết nối PC ↔ Điện thoại thành Mussy Connect: tự động tìm thiết bị Mussy trong mạng Wi-Fi để ghép đôi chỉ bằng mã PIN 6 số hoặc quét QR trên Android, tự động phát tiếp đúng bài và vị trí mili-giây đang nghe trên điện thoại theo thời gian thực, đồng thời sửa lỗi nút xám tàng hình trên hộp thoại LAN.",
      en: "Upgrades PC ↔ Phone connectivity into Mussy Connect: zero-config LAN discovery lets you pair using only a 6-digit PIN or Android's built-in QR scanner, picks up whatever your phone is playing at the exact millisecond with live sync and 1-tap speaker handoff, plus fixes the blank gray button in the LAN modal.",
    },
    highlights: [
      {
        vi: "Nhập mã PIN 6 số là nối, không cần gõ IP:Port — tự quét thiết bị Mussy cùng Wi-Fi qua UDP (cổng 45679), hỗ trợ chọn nhanh thiết bị tìm thấy hoặc quét QR trực tiếp từ Mussy Android v1.0.2",
        en: "Zero-IP 6-digit PIN pairing: automatically discovers Mussy devices on your Wi-Fi via UDP (port 45679), with instant device chips and direct QR scanning from Mussy Android v1.0.2",
      },
      {
        vi: "Phát tiếp & đồng bộ nhạc tức thời 2 chiều: điện thoại đang nghe bài gì thì máy tính tự nhận bài và phát tiếp đúng giây đang dở (có bù độ trễ mạng), tự tạm dừng loa bên kia tránh phát đè, kèm nút 1 chạm chuyển loa và nút kết nối nhanh ngay trên thanh tiêu đề",
        en: "Real-time two-way playback continuity: PC picks up your phone's current track and position with latency compensation, auto-pauses the other speaker to prevent echo, plus 1-tap Handoff and a live Connect pill in the TitleBar",
      },
      {
        vi: "Sửa dứt điểm lỗi nút xám mất chữ trong hộp thoại LAN Sync (đổi sang đúng token --bg-canvas / --cta-primary-bg / --cta-primary-ink) và tự động mở cổng LAN ngay khi mở cửa sổ kết nối",
        en: "Fixed the invisible gray CTA button in the LAN Sync modal (migrated off missing --canvas-rgb to valid --cta-primary-bg / --cta-primary-ink tokens) and auto-starts LAN discovery when opening the modal",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung giao thức Mussy Connect trong lõi Rust (lan_sync.rs): UDP discovery cổng 45679 (không phát PIN ra mạng), các endpoint ghép đôi 2 chiều /info, /pair, /unpair, /playback, /control cùng 7 lệnh Tauri mới để ghép PIN 6 số và đồng bộ trạng thái phát tức thời.",
          en: "Implemented Mussy Connect in Rust (lan_sync.rs): UDP port 45679 discovery (PIN never broadcast), mutual HTTP /info, /pair, /unpair, /playback, and /control endpoints, plus 7 Tauri commands for 6-digit PIN pairing and live playback continuity.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Thêm kho trạng thái toàn cục (lan-connect-store.ts), cầu đồng bộ phát nhạc (DesktopSyncBridge.tsx) và nút truy cập nhanh Mussy Connect kèm chấm xanh trạng thái ngay trên thanh tiêu đề (TitleBar.tsx) với chế độ tự bám theo & chống phát đè 2 loa.",
          en: "Added global Mussy Connect store (lan-connect-store.ts), continuous playback bridge (DesktopSyncBridge.tsx), and a live-status Connect button in the TitleBar with follow mode, 1-tap Handoff, and single-speaker auto-pause.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi nút chính bị xám tàng hình chữ trong LanSyncModal.tsx do dùng biến màu --canvas-rgb không tồn tại; thiết kế lại giao diện hộp thoại gọn gàng với ô nhập 6 số lớn, danh sách máy tự tìm thấy và phần nhập IP/QR thủ công gập gọn.",
          en: "Fixed the invisible gray button in LanSyncModal.tsx caused by an undefined --canvas-rgb token; streamlined the modal with an oversized 6-digit PIN input, live discovered-device chips, and collapsible manual IP/QR fallback.",
        },
      },
    ],
  },
  {
    version: "1.0.35",
    tag: "v1.0.35",
    date: "2027-01-01",
    title: {
      vi: "Sửa triệt để lỗi phát nhạc & tải chậm YouTube Music, Đồng bộ & Sao lưu 2 chiều với Android",
      en: "Playback & Fast-Load Overhaul for YouTube Music + Two-Way Android Sync & Backup",
    },
    summary: {
      vi: "Khắc phục triệt để tình trạng bấm phát nhạc bị lỗi 403 giữa bài hoặc chờ tải quá lâu trên YouTube Music bằng kiểm tra EOF-first, ngắt mạch 20 phút và khởi động sẵn WebPO ngầm; đồng thời bổ sung hoàn chỉnh tính năng Đồng bộ & Sao lưu (.mussy-sync.json & Wi-Fi LAN QR/PIN 6 số) tương thích 1:1 với Mussy Android.",
      en: "Eliminated mid-song HTTP 403 playback failures and slow track loads on YouTube Music via EOF-first preflight, a 20-minute direct-cliff circuit breaker, and silent startup WebPO pre-warming; plus full 1:1 Android Sync & Backup (.mussy-sync.json & Wi-Fi LAN QR/6-digit PIN).",
    },
    highlights: [
      {
        vi: "Phát nhạc siêu nhanh & không còn lỗi đứt đoạn giữa bài: kiểm tra EOF chặn sớm mốc 1.5 MB trong 1 lượt, tự khởi động sẵn WebPO ngầm khi mở app và gửi kèm visitorData thật + poToken 2 chế độ",
        en: "Instant, reliable YouTube Music playback: 1-request EOF-first preflight catches the 1.5 MB cliff immediately, silent startup WebPO pre-warming, real visitorData & dual PoToken binding",
      },
      {
        vi: "Ngắt mạch 20 phút + singleflight: bỏ qua các client mobile bị chặn lặp đi lặp lại trên bài kế tiếp nhưng vẫn giữ lõi Rust Native WASAPI cho tệp nhạc cục bộ, hồi phục mượt khi rớt stream giữa bài",
        en: "20-minute direct-cliff circuit breaker + singleflight deduplication skips doomed mobile probes on subsequent tracks while keeping Pure-Rust WASAPI for local files, plus seamless mid-song recovery",
      },
      {
        vi: "Đồng bộ & Sao lưu 1:1 với Mussy Android: xuất/nhập gói .mussy-sync.json chuẩn chung và Đồng bộ Wi-Fi LAN 2 chiều qua mã QR / PIN 6 số (Thư viện, Playlist, Bài thích, Lịch sử, Lời bài hát, Sound Studio DSP & Giao diện)",
        en: "1:1 Sync & Backup parity with Mussy Android: lossless .mussy-sync.json export/import plus two-way Wi-Fi LAN QR / 6-digit PIN sync for Library, Playlists, Likes, History, Lyrics, DSP & Appearance",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Nâng cấp preflight luồng âm thanh Rust (audio_stream.rs): kiểm tra byte cuối EOF đầu tiên để phát hiện mốc chặn 1.5 MB của YouTube chỉ trong 1 request (~120ms), chạy song song ANDROID_VR 1.65.10 và IOS 20.14.2 (loại bỏ ANDROID_VR 1.61.48 cũ), cùng mạch ngắt 20 phút tự reset khi đăng nhập/đăng xuất YouTube Music.",
          en: "Upgraded Rust stream preflight (audio_stream.rs): probes EOF first to detect YouTube's 1.5 MB cliff in a single ~120ms request, races updated ANDROID_VR 1.65.10 and IOS 20.14.2 in parallel (retiring dead 1.61.48), and adds a 20-minute direct-block circuit breaker cleared on YT Music auth changes.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Cải tiến toàn diện WebPO resolver (ytm-webpo-resolver.ts): lấy visitorData thật qua /sw.js_data, truyền serviceIntegrityDimensions.poToken vào /player, tự dự phòng giữa pot theo videoId và visitorData trên cùng URL giải mã, gộp request trùng bằng singleflight và tự khởi động sẵn ngầm sau 1.5 giây khi mở ứng dụng.",
          en: "Overhauled the WebPO resolver (ytm-webpo-resolver.ts): fetches real visitorData via /sw.js_data, passes serviceIntegrityDimensions.poToken to /player, falls back cleanly between videoId-bound and visitorData-bound pot tokens on the same deciphered URL, deduplicates concurrent calls via singleflight, and pre-warms silently 1.5s after launch.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Bổ sung mục Đồng bộ & Sao lưu trong Cài đặt tương thích 1:1 với Mussy Android: hỗ trợ Xuất / Nhập tệp sao lưu .mussy-sync.json (ghép nguyên tử không trùng lặp, giữ nguyên Lời bài hát đã lưu, Sound Studio DSP, Giao diện & Âm thanh thông minh) và máy chủ Đồng bộ Wi-Fi LAN nội bộ (chỉ chấp nhận IP nội mạng RFC-1918 + mã PIN 6 số + quét mã QR / Cổng web trình duyệt).",
          en: "Added full Sync & Backup in Settings with 1:1 Mussy Android parity: lossless .mussy-sync.json export/import with atomic deduplicated merging (Library, Playlists, Likes, History, Saved Lyrics, Sound Studio DSP, Appearance & Smart Audio) plus an RFC-1918-only Wi-Fi LAN Sync server with 6-digit PIN, QR code & built-in browser Web Portal.",
        },
      },
    ],
  },
  {
    version: "1.0.34",
    tag: "v1.0.34",
    date: "2026-12-30",
    title: {
      vi: "Khôi phục Nền Động Aurora, Sửa Banner Cập Nhật & Gọn Gàng Trang Nghệ Sĩ",
      en: "Restored Liquid Aurora Ambient Motion, UpdateBanner Fix & Streamlined Artist Page",
    },
    summary: {
      vi: "Khôi phục chuyển động nền động cực quang mượt mà bằng GPU trên toàn bộ ứng dụng, sửa triệt để lỗi banner cập nhật bị đè/xuyên chữ kèm trích xuất ghi chú tiếng Việt tự động, và bỏ mục Video 16:9 trên trang Nghệ sĩ để tập trung trọn vẹn cho âm nhạc.",
      en: "Restored smooth GPU-composited liquid aurora ambient motion across the app, fixed UpdateBanner overlap and bleed-through with automated curated release notes, and removed the standalone 16:9 Video shelf on Artist pages to keep Mussy focused on music.",
    },
    highlights: [
      {
        vi: "Khôi phục nền động cực quang (Liquid Aurora) mượt mà 2 lớp ngược chiều bằng GPU trên Màn hình phát lớn, Thanh bên phải và Nền toàn ứng dụng",
        en: "Restored smooth dual-layer GPU-composited liquid aurora motion across ExpandedPlayer, RightPanel, and full-app AmbientTrackBackdrop",
      },
      {
        vi: "Sửa lỗi Banner Cập nhật (UpdateBanner) bị đè thanh điều hướng & xuyên chữ: đặt nổi trên PlayerDock, nền đặc dễ đọc, hiển thị trọn nội dung và tự động trích xuất ghi chú tiếng Việt khi phát hành",
        en: "Fixed UpdateBanner overlap & bleed-through: portaled clear of TopBar & PlayerDock with opaque dark/light surface, full wrapped notes, clean git-prefix stripping, and automated release changelog extraction",
      },
      {
        vi: "Bỏ mục Video 16:9 trên trang Nghệ sĩ để giữ trải nghiệm nghe nhạc gọn gàng, tập trung",
        en: "Removed the standalone 16:9 Video shelf from Artist pages to keep Mussy focused cleanly on music playback",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Khôi phục nền động cực quang bằng texture tiền xử lý 96×96 không dùng live CSS blur: 2 lớp trôi ngược chiều cùng mặt nạ tròn mờ viền mượt trên ExpandedPlayer, RightPanel và AmbientTrackBackdrop; duy trì chuyển động nhẹ nhàng cả khi tạm dừng ở chế độ Nền động và tự tạm ngừng khi ẩn xuống Khay hệ thống, chọn Nền tĩnh hoặc bật Giảm chuyển động.",
          en: "Restored GPU-composited liquid aurora ambient motion across ExpandedPlayer, RightPanel, and full-app AmbientTrackBackdrop using dual counter-drifting pre-baked 96×96 textures and a feathered circular aurora mask; stays smoothly animated while paused in Dynamic mode and pauses automatically in System Tray, Static mode, or Reduce Motion.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa bố cục & độ tương phản của UpdateBanner: render qua Portal vào document.body (bottom-[96px] z-[105]) tách khỏi TopBar và PlayerDock, dùng nền đặc tối/sáng loại bỏ xuyên chữ, bỏ cắt dòng (line-clamp-2), lọc sạch tiền tố git (release/feat/fix/chore) và tự động trích xuất ghi chú tiếng Việt từ changelog trong workflow phát hành.",
          en: "Fixed UpdateBanner overlap & readability: portaled to document.body at bottom-[96px] z-[105] clear of TopBar and PlayerDock, switched to an opaque dark/light surface to eliminate bleed-through, removed line-clamp-2 truncation, stripped raw git commit prefixes, and wired automated curated Vietnamese changelog extraction in .github/workflows/release.yml.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Loại bỏ hàng thẻ Video 16:9 riêng lẻ trên trang Nghệ sĩ (giữ nguyên tùy chọn video nền không tiếng trên ảnh bìa Nghệ sĩ) để giao diện gọn gàng và tập trung hoàn toàn vào nghe nhạc.",
          en: "Removed the standalone 16:9 Music Videos shelf on Artist pages (while retaining the optional silent animated hero banner backdrop) so Mussy stays cleanly focused on music playback.",
        },
      },
    ],
  },
  {
    version: "1.0.33",
    tag: "v1.0.33",
    date: "2026-12-30",
    title: {
      vi: "Lọc & Sắp xếp bài hát Nghệ sĩ, Làm mới Nhật ký cập nhật & Desktop Widget Tràn viền",
      en: "Artist Track Sorting & Filtering, Redesigned Changelog Modal & Full-Bleed Desktop Widget",
    },
    summary: {
      vi: "Nâng cấp trang Nghệ sĩ với 8 kiểu sắp xếp (lượt xem, ngày phát hành, thời lượng, A–Z) & bộ lọc nâng cao, thiết kế lại hoàn toàn modal Nhật ký cập nhật 2 cột nổi trên mọi lớp và thay thế Desktop Widget sang 4 kiểu ảnh bìa tràn viền hiện đại.",
      en: "Upgraded Artist pages with 8 sort modes (views, release date, duration, A–Z) & advanced filters, redesigned the in-app Changelog modal as a high-contrast 2-pane overlay above PlayerDock, and overhauled the Desktop Widget into 4 cohesive full-bleed artwork presets.",
    },
    highlights: [
      {
        vi: "Trang Nghệ sĩ hỗ trợ sắp xếp theo Lượt xem/Ngày phát hành/Thời lượng/A–Z, lọc Năm/Thời lượng/Đã thích và hiển thị lượt phát gọn gàng",
        en: "Artist page adds Views/Release Date/Duration/A–Z sorting, Year/Duration/Liked filters, and compact play-count badges",
      },
      {
        vi: "Modal Nhật ký cập nhật mới có nền đặc độ tương phản cao nổi trên PlayerDock kèm thanh nhảy phiên bản bên trái",
        en: "Redesigned Changelog modal portaled above PlayerDock with opaque dark/light surface & sticky Version Jump Rail",
      },
      {
        vi: "4 kiểu Desktop Widget ảnh bìa tràn viền mới (Tràn viền mặc định, Ngang tràn viền, Lời nhạc tràn viền, Thanh gọn) + bộ chọn trực quan trong Cài đặt",
        en: "4 cohesive full-bleed artwork Desktop Widget presets (Poster default, Cinema, Lyrics, Pill) with live Settings visual picker",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung bộ trích xuất lượt xem/lượt phát YouTube Music đa ngôn ngữ (Việt/Anh) và giữ trọn metadata (lượt phát, ngày/năm phát hành) khi gộp danh sách bài hát Nghệ sĩ; hỗ trợ 8 kiểu sắp xếp, bộ lọc Năm/Thời lượng/Đã thích, thẻ lọc đang bật và nút Phát/Ngẫu nhiên chạy đúng thứ tự đã lọc.",
          en: "Added multilingual EN/VI YouTube Music view/play-count extraction and metadata merge preservation (playCount, releaseDate, releaseYear) on Artist pages, plus 8 sort modes, Year/Duration/Liked filter popover, active filter chips, compact play counts on track rows, and filtered Play/Shuffle queuing.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Làm lại hoàn toàn Desktop Widget: loại bỏ kiểu Băng Cassette & hộp cũ, thay bằng 4 kiểu ảnh bìa tràn viền đồng nhất (Tràn viền 268×300 làm mặc định mới ở cả Rust & UI, Ngang tràn viền, Lời nhạc tràn viền, Thanh gọn), tự chuyển đổi cấu hình cũ và bổ sung bộ chọn 4 thẻ trực quan đồng bộ trực tiếp trong Cài đặt.",
          en: "Overhauled the Desktop Widget: retired retro Cassette and boxy layouts in favor of 4 full-bleed cover presets (Poster 268×300 new default in Rust & UI, Cinema, Lyrics, Pill), added automatic legacy style migration, a 4-card visual picker in Settings, and live bi-directional style sync.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thiết kế lại modal Nhật ký cập nhật (ChangelogModal): render qua Portal vào document.body (z-120) nằm trên thanh phát PlayerDock, dùng nền đặc độ tương phản cao (không còn xuyên chữ khi bật độ mờ thấp) và bố cục 2 cột với thanh nhảy nhanh theo phiên bản kèm bộ đếm từng danh mục.",
          en: "Redesigned ChangelogModal: portaled into document.body (z-120) above PlayerDock, switched to opaque high-contrast dark/light surfaces to eliminate glass bleed-through, and introduced a 2-pane editorial layout with a sticky Version Jump Rail and category count tabs.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Cố định an toàn cắt chuỗi UTF-8 trong bộ phân tích lượt phát tiếng Việt/Unicode trên Rust và tinh chỉnh vùng nhấn thanh điều khiển của Widget Thanh gọn (Pill) khi rê chuột.",
          en: "Hardened UTF-8 boundary slicing in Rust's multilingual play-count parser and refined hover-bar hitboxes and self-echo deduplication in the Pill Desktop Widget.",
        },
      },
    ],
  },
  {
    version: "1.0.32",
    tag: "v1.0.32",
    date: "2026-12-30",
    title: {
      vi: "Sửa toàn diện chuyển bài, Chồng âm (Crossfade), Studio Âm thanh DSP & Khay hệ thống",
      en: "Track Switching, Crossfade, Sound Studio DSP & System Tray Stability Overhaul",
    },
    summary: {
      vi: "Khắc phục triệt để các lỗi chuyển bài, chồng âm 5s, lặp 1 bài, tua cuối bài, hiệu ứng Studio Âm thanh (8D, Reverb, EQ, Limiter) và đánh thức cửa sổ từ System Tray trên lõi âm thanh thuần Rust WASAPI.",
      en: "Resolved track-switching races, 5s crossfade & Repeat-One cutoffs, end-of-track seek deadlocks, Sound Studio DSP accuracy & popover clipping, and Windows Tray suspend/wake synchronization across the native Rust WASAPI engine.",
    },
    highlights: [
      {
        vi: "Chuyển bài nhanh, chồng âm 5s, Lặp 1 bài, Hẹn giờ tắt & tua cuối bài hoạt động chuẩn xác không khựng",
        en: "Reliable rapid track switching, 5s crossfade, Repeat-One, Sleep Timer, and end-of-track seeking without stalls",
      },
      {
        vi: "Cải thiện độ chuẩn xác Studio Âm thanh DSP (8D, Reverb, 10-Band EQ, Limiter) và sửa lỗi cắt khuất mục cuối",
        en: "Upgraded Sound Studio DSP fidelity (8D, Reverb, 10-Band EQ, Limiter) and fixed popover clipping & full Reset",
      },
      {
        vi: "Khắc phục lỗi đơ UI khi mở lại từ System Tray, chống nhấn đúp phím media SMTC & bật phím tắt Mini Lyrics",
        en: "Eliminated Windows Tray resume UI freeze, deduplicated SMTC/hardware media keys, and wired Mini Lyrics hotkey",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Khắc phục lỗi sự kiện trạng thái cũ 200ms ghi đè khi chuyển bài nhanh, bỏ qua yêu cầu bị thay thế (SUPERSEDED), giữ đúng vị trí giây khi fallback lỗi giải mã giữa bài, hồi phục tua ở 2 giây cuối/EOF, tách cache AAC riêng cho lõi Rust và làm mượt bộ chuyển mẫu 44.1kHz→48kHz.",
          en: "Fixed stale 200ms monitor ticks overwriting track switches, ignored SUPERSEDED races, preserved playback position on mid-track decode fallback, revived seeks near EOF, isolated Rust AAC-only stream caching, and fixed 44.1kHz→48kHz resampler continuity.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi Chồng âm (5s) làm nhảy bài khi bật Lặp 1 bài hoặc cắt sớm 5 giây ở bài cuối; đồng bộ Hẹn giờ hết bài & hẹn giờ theo phút ngay cả khi ẩn xuống Tray và loại bỏ khóa chặn (lock-free) trên luồng WASAPI thời gian thực.",
          en: "Fixed 5s Crossfade breaking Repeat-One and cutting off the final track 5s early; synced Sleep-After-Track and Tray-safe timed Sleep Timer into Rust, and made WASAPI callback cancellation lock-free.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp chất lượng DSP thuần Rust (giữ nguyên cài đặt DSP khi đổi sample rate & tự phục hồi khi rút/đổi thiết bị âm thanh, soft-clipper C¹ mượt, 8D Brown & Duda chuẩn hóa, allpass Reverb ổn định, bypass Preamp khi tắt EQ + bộ lọc Low/High Shelf, giảm tải IPC khi kéo thanh trượt) và mở rộng khung Studio Âm thanh kèm thanh cuộn mảnh, nút đặt lại cả FX & EQ và cảnh báo khi đang phát IFrame tắt DSP.",
          en: "Hardened native Rust DSP (preserved settings across sample-rate changes & device reconnects, C¹ continuous soft-clipper, normalized Brown & Duda 8D, unity-magnitude Schroeder reverb allpass, EQ preamp bypass + low/high shelf, throttled DSP IPC) and fixed Sound Studio popover height/scrollbar clipping, full FX+EQ Reset, and DSP-bypassed banner.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Chống lỗi kẹt trạng thái đóng băng WebView2 dưới Tray (suspend_gen) và tự đồng bộ lại trạng thái khi mở cửa sổ, chống nhảy đúp phím cứng media/SMTC và kích hoạt phím tắt bật/tắt Mini Lyrics.",
          en: "Fixed Windows Tray WebView2 suspend race (suspend_gen) with reliable wake resync, deduplicated SMTC and hardware media keys, and registered the toggle_mini_lyrics global hotkey.",
        },
      },
    ],
  },
  {
    version: "1.0.31",
    tag: "v1.0.31",
    date: "2026-12-09",
    title: {
      vi: "Nhật ký cập nhật (Changelog) trong ứng dụng & Xem nhanh Có gì mới khi nâng cấp",
      en: "In-App Release Changelog, What's New Modal & Update Banner Release Notes",
    },
    summary: {
      vi: "Xem trọn bộ lịch sử thay đổi song ngữ Việt–Anh ngay trong Mussy Desktop, xem trước ghi chú cập nhật trên banner báo update và tự hiện tóm tắt Có gì mới sau mỗi lần nâng cấp.",
      en: "Browse full bilingual release changelogs directly inside Mussy Desktop, preview incoming update notes on the Update Banner, and see a one-time What's New summary after upgrading.",
    },
    highlights: [
      {
        vi: "Modal Nhật ký cập nhật ngay trong Cài đặt & thẻ Giới thiệu, hỗ trợ lọc theo danh mục",
        en: "Built-in Release Changelog modal in Settings & About with category filters",
      },
      {
        vi: "Hiển thị trực tiếp gạch đầu dòng Có gì mới trên Banner thông báo cập nhật",
        en: "Live release-note highlights previewed right inside the Update Banner",
      },
      {
        vi: "Tự động mở thông báo Có gì mới 1 lần duy nhất sau khi nâng cấp phiên bản",
        en: "Automatic one-time What's New modal after upgrading to a newer version",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung Modal Nhật ký cập nhật (ChangelogModal, tách chunk lazy) với bộ lọc Tính năng mới / Giao diện / Sửa lỗi / Hệ thống và nút mở nhanh trong Cài đặt → Cập nhật ứng dụng & trang Giới thiệu.",
          en: "Added a lazy-loaded ChangelogModal with category filter tabs accessible from Settings → Application Updates and the Support/About version badge.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Hiển thị tóm tắt nội dung cập nhật ngay trên UpdateBanner và mục Cập nhật trong Cài đặt, kèm tự động mở modal Có gì mới một lần khi người dùng vừa nâng cấp phiên bản.",
          en: "Surfaced parsed release notes directly in UpdateBanner and Settings, plus a one-time automatic What's New modal for returning users after upgrading.",
        },
      },
    ],
  },
  {
    version: "1.0.30",
    tag: "v1.0.30",
    date: "2026-12-09",
    title: {
      vi: "Lõi âm thanh Pure-Rust WASAPI & DSP, Đóng băng WebView2 dưới Tray & Tối ưu RAM/GPU",
      en: "Pure-Rust Native WASAPI Audio & DSP Engine, WebView2 Tray Suspension & GPU/RAM Optimization",
    },
    summary: {
      vi: "Chuyển toàn bộ giải mã nhạc, Sound Studio DSP và phát nền sang lõi Rust (Symphonia + CPAL WASAPI), cho phép Windows đóng băng hoàn toàn WebView2 khi thu xuống System Tray.",
      en: "Moved audio decoding, full Sound Studio DSP, and background queue playback into pure Rust (Symphonia + CPAL WASAPI), enabling true Windows WebView2 suspension in the System Tray.",
    },
    highlights: [
      {
        vi: "Phát nhạc thuần Rust WASAPI kèm đủ 10-band EQ, 8D, Reverb, Delay & Limiter",
        en: "Pure-Rust WASAPI playback with full 10-band EQ, 8D, Reverb, Delay & Limiter DSP",
      },
      {
        vi: "Đóng băng WebView2 thật sự (TrySuspend + Low Memory) khi ẩn xuống System Tray",
        en: "True Windows WebView2 TrySuspend + Low Memory mode when minimized to System Tray",
      },
      {
        vi: "Bake ảnh nền ambient 1 lần/bài thay blur 60fps & tách bundle lazy-load siêu nhẹ",
        en: "Once-per-track baked ambient backdrops replacing 60fps blur & lazy-split bundles",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Xây dựng lõi phát nhạc thuần Rust (Symphonia + CPAL WASAPI) hỗ trợ MP3, FLAC, WAV, OGG, M4A/AAC, đọc HTTP Range theo chunk 256 KB (~6 MB LRU), crossfade equal-power và tự bỏ qua SponsorBlock.",
          en: "Built a pure-Rust audio engine (Symphonia + CPAL WASAPI) for MP3, FLAC, WAV, OGG, and M4A/AAC with 256 KB HTTP Range caching (~6 MB LRU), equal-power crossfade, and autonomous SponsorBlock skipping.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Chuyển trọn bộ Sound Studio DSP (Preamp, 10-band Peaking EQ, Spatial Width, Balance, 8D Binaural, Stereo Delay, 4 preset Reverb, Loudness Limiter) xuống Rust thời gian thực.",
          en: "Ported the complete Sound Studio DSP chain (Preamp, 10-band EQ, Spatial Width, Balance, 8D Binaural, Stereo Delay, 4 Reverb presets, Loudness Limiter) to real-time Rust.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Kích hoạt chế độ Low Memory + TrySuspend của WebView2 khi ẩn cửa sổ xuống Tray; SMTC, System Tray và Global Hotkeys điều khiển trực tiếp vào Rust, tự đồng bộ lại UI khi mở lên.",
          en: "Enabled Windows WebView2 Low Memory + TrySuspend in System Tray; SMTC, Tray, and Global Hotkeys control Rust directly and resync the UI smoothly on wake.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thay thế blur 60fps liên tục bằng texture 64×64 bake 1 lần mỗi bài, tách bundle bằng React.lazy và hủy hẳn cửa sổ Widget/Mini Lyrics khi đóng để giải phóng RAM.",
          en: "Replaced 60fps CSS blur animations with once-per-track 64×64 baked textures, lazy-split secondary routes, and destroyed floating overlays on close to reclaim RAM.",
        },
      },
    ],
  },
  {
    version: "1.0.29",
    tag: "v1.0.29",
    date: "2026-12-08",
    title: {
      vi: "Lời Karaoke chạy từng chữ 60fps, Tự lưu vị trí khi tắt app & Đồng bộ 2 chiều YT Music",
      en: "60fps Word-by-Word Karaoke Lyrics, Abrupt-Close Resume & 2-Way YT Music Sync",
    },
    summary: {
      vi: "Ra mắt chế độ lời bài hát Karaoke chạy mượt 60fps từng chữ, tự động lưu lại đúng vị trí giây đang nghe khi tắt app đột ngột và đồng bộ lịch sử + nút Thích hai chiều với YouTube Music.",
      en: "Introduced 60fps word-level Karaoke lyric sweep, automatic playback recovery across abrupt exits, and auth-gated YouTube Music watchtime & two-way Like sync.",
    },
    highlights: [
      {
        vi: "Karaoke quét mượt từng chữ 60fps (YRC/ELRC chuẩn từng từ + nội suy LRC)",
        en: "60fps word-by-word Karaoke sweep with exact YRC/ELRC & smart LRC timing",
      },
      {
        vi: "Tự động lưu đúng giây đang nghe kể cả khi tắt ứng dụng đột ngột",
        en: "Automatic playback position persistence across abrupt exits",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm Karaoke chạy từng chữ 60fps trên Trình phát mở rộng và Mini Lyrics nổi, hỗ trợ nguồn NetEase YRC và nội suy thông minh cho LRC thường.",
          en: "Added 60fps word-sync Karaoke lyrics in Expanded Player and Mini Lyrics with NetEase YRC support and LRC estimation.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Lưu tự động bài đang phát và mốc giây định kỳ 2 giây cũng như ngay khi tua, ẩn hoặc đóng cửa sổ để mở lại nghe tiếp ngay đúng vị trí.",
          en: "Continuously persisted active track and playback timestamp on seek, blur, hide, and close for instant session resume.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Đồng bộ thời lượng nghe (watchtime) và nút Thích 2 chiều an toàn khi đã đăng nhập YouTube Music.",
          en: "Implemented auth-gated YouTube Music watchtime tracking and two-way Like sync.",
        },
      },
    ],
  },
  {
    version: "1.0.28",
    tag: "v1.0.28",
    date: "2026-12-07",
    title: {
      vi: "Thiết kế lại Thư viện (Library Hub), Chi tiết Playlist & Ghim ở Sidebar",
      en: "Redesigned Library Hub, Playlist Detail View & Sidebar Placement",
    },
    summary: {
      vi: "Làm mới giao diện Thư viện với ảnh bìa ghép 4 ô (Artwork Mosaic), trang chi tiết playlist hỗ trợ đổi tên/thêm nhanh bài hát và đặt playlist ghim ngay trong Sidebar.",
      en: "Redesigned the Library Hub with 2×2 artwork mosaics, full Playlist Detail management, and Sidebar playlist shortcuts.",
    },
    highlights: [
      {
        vi: "Ảnh bìa ghép 4 ô (Artwork Mosaic) tự động & màn hình Chi tiết Playlist đầy đủ",
        en: "Automatic 2×2 artwork mosaics and full Playlist Detail workspace",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Làm mới LibraryView theo bố cục Hub hiện đại với ảnh bìa ghép 4 bài và sắp xếp nút Tạo/Ghim danh sách phát trong mục Thư viện trên Sidebar.",
          en: "Redesigned LibraryView with 2×2 playlist mosaics and organized Create/Pinned playlists inside Sidebar Library.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Bổ sung màn hình Chi tiết Playlist hỗ trợ đổi tên, thêm nhanh bài từ thư viện, xóa từng bài và lưu bản sao từ playlist đồng bộ YT Music.",
          en: "Added Playlist Detail view with rename, quick-add track drawer, track removal, and local copies of synced YT Music playlists.",
        },
      },
    ],
  },
  {
    version: "1.0.27",
    tag: "v1.0.27",
    date: "2026-12-06",
    title: {
      vi: "Năm phát hành, Tìm kiếm phân trang \"Tìm thêm\" & Đủ đĩa đơn Nghệ sĩ",
      en: "Release Years, Paginated Search Load-More & Full Artist Singles",
    },
    summary: {
      vi: "Hiển thị năm phát hành trên Album/Đĩa đơn, mở rộng tìm kiếm phân trang không còn giới hạn 12 bài và hiển thị đầy đủ kệ Đĩa đơn trên trang Nghệ sĩ.",
      en: "Surfaced release years across albums and search, enabled paginated Load More search beyond 12 results, and completed Artist singles shelves.",
    },
    highlights: [
      {
        vi: "Tìm kiếm phân trang vô hạn với nút \"Tìm thêm\" từ YouTube Music",
        en: "Paginated search with live Load More continuation tokens",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Hỗ trợ phân trang tìm kiếm thực (ytm_search_paged) kèm nút Tìm thêm giúp duyệt sâu danh sách kết quả.",
          en: "Added real paginated YouTube Music search (ytm_search_paged) with Load More.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Tách chuẩn năm phát hành khỏi tiêu đề phụ, phân loại đúng kệ Đĩa đơn Nghệ sĩ và tinh chỉnh cuộn trang Album.",
          en: "Separated release year metadata cleanly, fixed Artist singles classification, and refined Album scrolling.",
        },
      },
    ],
  },
  {
    version: "1.0.26",
    tag: "v1.0.26",
    date: "2026-12-06",
    title: {
      vi: "Thanh trượt Kính mờ / Khung viền & Hiệu ứng chuyển cảnh mượt",
      en: "Customizable Glass/Frame Sliders & Smooth Overlay Choreography",
    },
    summary: {
      vi: "Tùy chỉnh trực tiếp phong cách khung (Glass/Frosted/Outline/Matte), độ trong suốt, độ mờ kính và kiểu chuyển động giao diện trong Cài đặt.",
      en: "Added live sliders for glass opacity, blur, surface styles, and selectable motion presets in Settings.",
    },
    highlights: [
      {
        vi: "Chỉnh trực tiếp kiểu bề mặt, độ đục kính (15–100%) & độ mờ (0–32px)",
        en: "Live frame style, surface opacity (15–100%), and glass blur (0–32px) controls",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thêm Appearance & Frame Studio với thanh trượt độ mờ/độ trong suốt, 3 kiểu chuyển động (Mượt mà/Sống động/Tối giản) và khôi phục mặc định.",
          en: "Added Appearance & Frame Studio sliders, three motion styles, and one-click defaults reset.",
        },
      },
    ],
  },
  {
    version: "1.0.25",
    tag: "v1.0.25",
    date: "2026-12-06",
    title: {
      vi: "Cài đặt 2 cột, Background Studio & Tối ưu máy cấu hình yếu",
      en: "2-Column Settings, Background Studio & Low-End PC Optimization",
    },
    summary: {
      vi: "Tổ chức lại Cài đặt theo 2 cột có ô tìm kiếm nhanh, bổ sung Background Studio (Động / Tĩnh / Đơn sắc) và hồ sơ tối ưu 1 chạm cho máy yếu.",
      en: "Rebuilt Settings with searchable 2-column categories, Background Studio modes, and a Low-End PC performance profile.",
    },
    highlights: [
      {
        vi: "Background Studio (Động / Tĩnh / Đơn sắc) & hồ sơ Tối ưu máy yếu 1 chạm",
        en: "Background Studio modes & one-click Low-End PC optimization profile",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thiết kế lại trang Cài đặt 2 cột có tìm kiếm nhanh và chuyển mục Ủng hộ sang trang riêng gọn gàng.",
          en: "Redesigned Settings into a searchable 2-column layout with Support moved to its own route.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Bổ sung hồ sơ hiệu năng cho máy yếu (giảm blur, giảm chuyển động, giới hạn độ phân giải ảnh bìa).",
          en: "Added Low-End PC performance preset reducing blur, motion, and high-res artwork decoding.",
        },
      },
    ],
  },
  {
    version: "1.0.24",
    tag: "v1.0.24",
    date: "2026-12-06",
    title: {
      vi: "Trang Album riêng, Tìm kiếm Hàng chờ tinh gọn & Ghim nổi Widget",
      en: "Dedicated Album Page, Quiet Queue Search & Pinned Desktop Widget",
    },
    summary: {
      vi: "Bổ sung trang Album riêng hỗ trợ lưu trọn album vào Thư viện, làm gọn tìm kiếm ngay trong Hàng chờ và mặc định ghim luôn nổi Desktop Widget.",
      en: "Launched dedicated Album view with full save, streamlined Queue search, and persistent always-on-top Desktop Widget pinning.",
    },
    highlights: [
      {
        vi: "Trang Album riêng (/album/:id) & Desktop Widget mặc định ghim luôn nổi",
        en: "Dedicated Album view (/album/:id) & pinned-by-default Desktop Widget",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Xây dựng trang AlbumView riêng cùng tab Album đã lưu trong Thư viện, mở trực tiếp từ trang Nghệ sĩ.",
          en: "Built dedicated AlbumView and Saved Albums tab linked from Artist release cards.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh giản hàng kết quả tìm kiếm trong Hàng chờ (Phát tiếp / Thêm hàng chờ / nhấn Esc xóa nhanh) và lưu trạng thái ghim Desktop Widget.",
          en: "Streamlined Queue inline search actions and persisted Desktop Widget always-on-top pin state.",
        },
      },
    ],
  },
  {
    version: "1.0.21",
    tag: "v1.0.21",
    date: "2026-12-05",
    title: {
      vi: "Sound Studio Pro: 10-Band EQ, 8D Audio, Reverb/Delay, AutoEQ & SponsorBlock",
      en: "Sound Studio Pro: 10-Band EQ, 8D Audio, Reverb/Delay, AutoEQ & SponsorBlock",
    },
    summary: {
      vi: "Ra mắt hệ thống phát luồng âm thanh trực tiếp cùng Sound Studio đầy đủ (EQ 10 băng tần, 8D, Reverb, Delay, AutoEQ) và tự động bỏ qua đoạn quảng cáo/intro với SponsorBlock.",
      en: "Introduced direct audio streaming with full Sound Studio DSP (10-band EQ, 8D, Reverb, Delay, AutoEQ) and automatic SponsorBlock skipping.",
    },
    highlights: [
      {
        vi: "Sound Studio 10-Band EQ, 8D Audio, Reverb/Delay, AutoEQ & SponsorBlock",
        en: "10-Band EQ, 8D Audio, Reverb/Delay, AutoEQ profiles & SponsorBlock",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Tích hợp luồng âm thanh trực tiếp, Sound Studio DSP, tra cứu profile tai nghe AutoEQ và tự bỏ qua đoạn không phải nhạc SponsorBlock (kèm sửa proxy chunk 2MB ở v1.0.23 và thống kê Recap PNG ở v1.0.22).",
          en: "Added direct audio streaming, Sound Studio DSP, AutoEQ headphone profiles, and SponsorBlock auto-skip (followed by Recap PNG stats in v1.0.22 and 2MB proxy chunking/stall recovery in v1.0.23).",
        },
      },
    ],
  },
  {
    version: "1.0.13",
    tag: "v1.0.13",
    date: "2026-12-04",
    title: {
      vi: "Windows SMTC, Discord RPC, Smart Radio, Nhạc nội bộ & Lời bài hát 4 tầng",
      en: "Windows SMTC, Discord RPC, Smart Radio, Local Music & 4-Tier Lyrics",
    },
    summary: {
      vi: "Nền tảng tính năng desktop cốt lõi: Windows SMTC, Discord Rich Presence, Smart Radio, phát nhạc nội bộ từ ổ cứng, bảng lệnh Ctrl+K, skin Widget Poster/Cassette và tìm lời thông minh 4 tầng.",
      en: "Core desktop suite introducing Windows SMTC, Discord Rich Presence, Smart Radio, Local Music playback, Ctrl+K palette, Widget skins, and smart 4-tier lyrics.",
    },
    highlights: [
      {
        vi: "Windows SMTC, Discord RPC, Local Music, Smart Radio, Ctrl+K & Lời 4 tầng",
        en: "Windows SMTC, Discord RPC, Local Music, Smart Radio, Ctrl+K & 4-Tier Lyrics",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Tích hợp Windows SMTC, Discord Rich Presence, thư viện nhạc nội bộ (mussy-local), Smart Radio, Ctrl+K, chọn phiên bản lời thông minh (v1.0.14–v1.0.15), skin Widget Poster/Cassette & Recap (v1.0.16) và video bìa Nghệ sĩ HD native (v1.0.18–v1.0.20).",
          en: "Integrated Windows SMTC, Discord RPC, local audio library, Smart Radio, Ctrl+K, smart lyrics picker (v1.0.14–v1.0.15), Widget Poster/Cassette & Recap (v1.0.16), and native HD Artist cover videos (v1.0.18–v1.0.20).",
        },
      },
    ],
  },
];
