import type { ReleaseEntry } from "@/types/release";

export const GITHUB_OWNER = "NguyenTaiPhat";
export const GITHUB_REPO = "MUSSY";
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_LATEST_RELEASE_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_API_RELEASES_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=50`;
export const GITHUB_API_COMPARE_BASE_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/compare`;

export const ANDROID_LATEST_RELEASE = {
  version: "1.0.4",
  tag: "v1.0.4",
  releaseTag: "android-v1.0.4",
  versionCode: 15,
  publishedAt: "2027-01-02T04:35:00Z",
  htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.4`,
  publicDownloadUrl: "https://mussy-vn.vercel.app/downloads/Mussy-v1.0.4-release.apk",
  sha256: "64ac22351b50f7f1bd78413b70356eae090f3ebbdf7f1fe659939666221287a7",
  asset: {
    name: "Mussy-v1.0.4-release.apk",
    url: "./downloads/Mussy-v1.0.4-release.apk",
    sizeBytes: 4_715_755,
    downloadCount: 0,
    format: "apk" as const,
  },
} as const;

export const CURATED_ANDROID_RELEASES: ReleaseEntry[] = [
  {
    version: "1.0.4",
    tag: "android-v1.0.4",
    publishedAt: "2027-01-02T04:35:00Z",
    title: {
      vi: "Mussy Android v1.0.4 — Gợi ý theo gu, Sửa 4 Widget, Online/Offline & Chuyển bài 1:1",
      en: "Mussy Android v1.0.4 — Personalized Quick Play, Fixed Widgets, Online/Offline & 1:1 Swipe Motion",
    },
    summary: {
      vi: "Cá nhân hóa hoàn toàn Gợi ý phát ngay theo sở thích cá nhân đã chọn (không lấy ngẫu nhiên), sửa triệt để 4 widget màn hình chính không còn kẹt bài cũ, bổ sung trạng thái Online/Offline trực tiếp toàn app, sửa dứt điểm lỗi bấm Nghệ sĩ tương tự và nâng cấp hiệu ứng chuyển bài 1:1 dưới tay cùng chuyển lời mượt.",
      en: "Personalizes Quick Play strictly from your chosen taste profile instead of random order, fixes all 4 Home Screen widgets sticking on old tracks, adds live Online/Offline status across the app, fixes tapping Related Artists, and upgrades 1:1 finger-follow track transitions and smooth lyrics switching.",
    },
    highlights: [
      {
        vi: "Gợi ý phát ngay theo gu cá nhân (không lấy ngẫu nhiên): tự sắp xếp bài hát, nghệ sĩ, thể loại & từ khóa theo nghệ sĩ, thể loại và 3–5 bài tủ bạn chọn + nút 1 chạm Chọn lại gu",
        en: "Personalized Quick Play (never random): ranks tracks, artists, genres & keywords strictly from your chosen artists, genres & 3–5 favorite tracks with a 1-tap Edit Taste button",
      },
      {
        vi: "Sửa triệt để 4 Widget màn hình chính (Poster, Cinema, Lyrics, Pill) + trạng thái Online/Offline trực tiếp toàn app + vá lỗi bấm Nghệ sĩ tương tự trong trang Nghệ sĩ",
        en: "Fixed all 4 Home Screen widgets (Poster, Cinema, Lyrics, Pill) + live Online/Offline app status & banner + fixed tapping Related Artists on Artist pages",
      },
      {
        vi: "Hiệu ứng chuyển bài 120Hz: vuốt ngang Live Peek 1:1 thấy bìa bài kế/trước dưới tay (prefetch cả prev & next), Breathing Cover khi Pause/Play, tách pha chữ 45ms/85ms, nút Play morph squircle, Elastic Scrubber & chuyển lời mượt không trắng khung",
        en: "120Hz track & lyrics motion: 1:1 finger-follow Live Peek for next/prev covers (dual prefetch), Breathing Cover on Pause/Play, 45ms/85ms text stagger, squircle Play morph, Elastic Scrubber & smooth lyrics fade-up transitions",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Cá nhân hóa hoàn toàn Gợi ý phát ngay, Nghệ sĩ nổi bật, Thể loại và Xu hướng tìm kiếm trên màn Tìm kiếm (SearchViewModel + SearchScreen) theo UserTasteProfile & lịch sử nghe thay vì ngẫu nhiên, kèm nút 1 chạm Chọn lại gu.",
          en: "Personalized Quick Play, featured artists, genres & trending chips in Search (SearchViewModel + SearchScreen) strictly from UserTasteProfile & listening history with a 1-tap Edit Taste button.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa triệt để 4 Widget Glance (MussyWidgets + WidgetStateStore + MussyPlaybackService + MussyWidgetActionReceiver): chuyển sang reactive StateFlow + PreferencesGlanceStateDefinition bên trong provideContent, tách tên file bìa theo hash URL chống dính bài/ảnh cũ, gửi explicit broadcast và tự khôi phục phiên khi bấm nút từ widget.",
          en: "Fixed all 4 Glance widgets (MussyWidgets + WidgetStateStore + MussyPlaybackService + MussyWidgetActionReceiver): reactive StateFlow + PreferencesGlanceStateDefinition inside provideContent, content-addressed cover cache files, explicit broadcasts, and automatic session restore on widget taps.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Bổ sung trạng thái Online / Offline trực tiếp toàn app (NetworkStatusMonitor + MussyNavHost + HomeScreen): hiển thị chip Online/Offline trên Trang chủ, thanh thông báo ngoại tuyến kèm nút mở nhanh Thư viện và tự tải lại khi có mạng.",
          en: "Added live Online / Offline status monitoring (NetworkStatusMonitor + MussyNavHost + HomeScreen): Home header Online/Offline badge, global offline banner with quick Library shortcut, and automatic reload on reconnect.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi bấm Nghệ sĩ tương tự trong trang Nghệ sĩ (MussyNavHost + ArtistScreen + ArtistViewModel + YtmRepository): tách pushDetailRoute khỏi launchSingleTop để mở nghệ sĩ mới mượt mà, chuẩn hóa mã MPLAUC và tự fallback tìm hồ sơ từ YouTube Music.",
          en: "Fixed Related Artists failing to open from Artist pages (MussyNavHost + ArtistScreen + ArtistViewModel + YtmRepository): pushes fresh detail backstack entries without launchSingleTop reuse, strips MPLA prefixes, and adds resilient YouTube Music search fallback.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp animation chuyển bài 120Hz (ExpandedPlayerSheet + MiniPlayerDock + TrackTransitionMotion): vuốt ngang Live Peek 1:1 (prefetch cả prev + next), Breathing Cover, tách pha chữ 45ms/85ms, nút Play morph squircle, Next/Prev nhún lò xo, Elastic Scrubber và chuyển lời bài hát mượt giữ bản lời cũ khi rời khung.",
          en: "Upgraded 120Hz track & lyrics motion (ExpandedPlayerSheet + MiniPlayerDock + TrackTransitionMotion): 1:1 Live Peek swipe (dual prev+next prefetch), Breathing Cover, 45ms/85ms stagger, squircle Play morph, directional Next/Prev spring kick, Elastic Scrubber & smooth lyrics swap.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.4`,
    assets: {
      exe: null,
      msi: null,
      apk: ANDROID_LATEST_RELEASE.asset,
    },
    totalDownloads: 0,
    isLatest: true,
  },
  {
    version: "1.0.3",
    tag: "android-v1.0.3",
    publishedAt: "2027-01-01T19:50:00Z",
    title: {
      vi: "Mussy Android v1.0.3 — Trang Nghệ sĩ tải nhẹ (Tải thêm) & Bấm thẳng nghệ sĩ ft.",
      en: "Mussy Android v1.0.3 — Lighter Artist Pagination & Clickable Feat. Artists",
    },
    summary: {
      vi: "Tối ưu trang Nghệ sĩ chỉ tải gọn 8 bài đầu kèm nút Tải thêm (+12 bài/lần) & Thu gọn cho nhẹ máy và dễ cuộn xuống Album/Đĩa đơn/Nghệ sĩ tương tự; đồng thời cho phép chạm trực tiếp vào tên nghệ sĩ ft. ngay trên bài hát và bảng tùy chọn ⋮ để mở ngay trang nghệ sĩ kết hợp.",
      en: "Streamlines Artist pages to show 8 tracks upfront with Load more (+12) and Show less controls so scrolling to Albums and Related Artists is effortless, plus makes featured (ft.) artists directly tappable across titles, track rows, player, and action sheets.",
    },
    highlights: [
      {
        vi: "Trang Nghệ sĩ tải gọn 8 bài đầu + nút Tải thêm (+12 · còn X bài) & Thu gọn, giảm tải khi mở nghệ sĩ có nhiều bài và lướt nhanh xuống Album/Nghệ sĩ tương tự",
        en: "Lighter Artist pages: shows 8 tracks upfront with Load more (+12) & Show less controls, keeping large discographies snappy and Albums easy to reach",
      },
      {
        vi: "Chạm trực tiếp nghệ sĩ ft. trên bài hát: tự tách các nghệ sĩ kết hợp (ft., feat., cùng với, với, &, x) trong cả tiêu đề lẫn dòng nghệ sĩ để mở thẳng trang nghệ sĩ feat",
        en: "Directly tappable ft. artists: parses collaborating artists across titles and subtitles so tapping any guest artist opens their profile immediately",
      },
      {
        vi: "Đồng bộ trên toàn ứng dụng (Nghệ sĩ, Album, Playlist, Tìm kiếm, Khám phá, Thư viện, Trình phát lớn & bảng ⋮) song song Mussy Desktop v1.0.37",
        en: "Consistent across Artist, Album, Playlist, Search, Explore, Library, Expanded Player & the ⋮ action sheet alongside Mussy Desktop v1.0.37",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Phân trang nhẹ trang Nghệ sĩ (ArtistScreen): hiển thị trước 8 bài hát thay vì đổ toàn bộ danh sách, kèm nút Tải thêm (+12 · còn X bài) và Thu gọn (tự đặt lại về 8 bài khi đổi nghệ sĩ hoặc lọc/sắp xếp).",
          en: "Lightweight Artist pagination (ArtistScreen): renders 8 tracks initially instead of dumping the full catalog, with Load more (+12) and Show less controls that reset cleanly on filter or artist changes.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Bổ sung ArtistCreditsParser + ClickableArtistCredits (LinkAnnotation.Clickable): cho phép chạm trực tiếp tên từng nghệ sĩ ft. trên tiêu đề bài hát, dòng nghệ sĩ và bảng tùy chọn ⋮ (tách riêng Xem nghệ sĩ & Xem nghệ sĩ feat) trên toàn bộ các màn hình.",
          en: "Added ArtistCreditsParser + ClickableArtistCredits (LinkAnnotation.Clickable): lets you tap individual ft. guest artists directly in track titles, artist lines, and the ⋮ action sheet across every screen.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Khắc phục tình trạng menu ⋮ trên trang Nghệ sĩ trước đây ẩn lựa chọn Xem nghệ sĩ với các bài hát hợp tác, đảm bảo mở thẳng được nghệ sĩ feat từ cả dòng bài lẫn menu tùy chọn.",
          en: "Fixed the Artist screen ⋮ action sheet previously hiding artist navigation on collaboration tracks, ensuring featured artists open reliably from both track rows and action sheets.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.3`,
    assets: {
      exe: null,
      msi: null,
      apk: {
        name: "Mussy-v1.0.3-release.apk",
        url: `${GITHUB_RELEASES_URL}/download/android-v1.0.3/Mussy-v1.0.3-release.apk`,
        sizeBytes: 4_699_371,
        downloadCount: 0,
        format: "apk" as const,
      },
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.2",
    tag: "android-v1.0.2",
    publishedAt: "2027-01-01T11:36:00Z",
    title: {
      vi: "Mussy Android v1.0.2 — Mussy Connect (PIN 6 số + Quét QR + Phát tiếp) & Nâng cấp Tìm kiếm",
      en: "Mussy Android v1.0.2 — Mussy Connect (6-Digit PIN, QR Scanner & Handoff) + Rich Search Hub",
    },
    summary: {
      vi: "Ra mắt Mussy Connect kết nối siêu nhanh với Mussy Desktop v1.0.36 qua mã PIN 6 số (tự tìm trong LAN không cần IP) hoặc quét QR trực tiếp trong app để phát tiếp bài đang nghe đúng mili-giây theo thời gian thực; đồng thời đại tu toàn bộ màn hình Tìm kiếm với gợi ý trực tiếp và các mục khám phá phong phú.",
      en: "Introduces Mussy Connect for instant pairing with Mussy Desktop v1.0.36 via zero-IP 6-digit PIN or built-in Camera2 QR scanner with real-time millisecond playback handoff, plus a completely redesigned Search Hub with live YouTube Music suggestions and rich discovery shelves.",
    },
    highlights: [
      {
        vi: "Mussy Connect kết nối 1 chạm: nhập PIN 6 số không cần IP (UDP discovery cổng 45679) hoặc mở Camera quét QR trực tiếp trong app + nút kết nối nhanh trên Trang chủ",
        en: "Zero-config Mussy Connect: pair via 6-digit PIN without typing an IP (UDP discovery port 45679) or scan QR directly with the built-in Camera2 scanner + Home quick button",
      },
      {
        vi: "Phát tiếp & đồng bộ nhạc tức thời 2 chiều (PC ↔ Điện thoại): điện thoại đang nghe gì thì máy tính tự nhận bài và phát tiếp đúng giây, giữ phiên liên tục mọi màn hình & 1 chạm chuyển loa",
        en: "Real-time two-way playback handoff (PC ↔ Phone): picks up your active track & position across screens with global background coordination, 1-tap speaker handoff & echo guard",
      },
      {
        vi: "Đại tu màn hình Tìm kiếm hết trống: gợi ý autocomplete trực tiếp từ YouTube Music, Xu hướng tìm kiếm, Nghe lại gần đây, Nghệ sĩ nổi bật, 12 thẻ thể loại ảnh bay & Gợi ý phát ngay",
        en: "Redesigned Search Hub: live YouTube Music autocomplete pills, 1-tap trending searches, Jump Back In, followed & featured artists, 12 floating genre cards & Quick Play tracks",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Ra mắt Mussy Connect (MussyLanSyncBridge + MussyConnectCoordinator + QrScannerDialog): tự phát hiện máy tính trong mạng Wi-Fi qua UDP 45679, ghép đôi chỉ bằng mã PIN 6 số hoặc máy quét QR Camera2 + ZXing tích hợp sẵn, và giữ đồng bộ trạng thái phát 2 chiều xuyên suốt mọi màn hình.",
          en: "Shipped Mussy Connect (MussyLanSyncBridge + MussyConnectCoordinator + QrScannerDialog): UDP 45679 LAN auto-discovery, zero-IP 6-digit PIN pairing, built-in Camera2 + ZXing QR scanner, and global two-way real-time playback continuity across all screens.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp toàn diện trang Tìm kiếm (SearchScreen + SearchViewModel): bổ sung gợi ý từ khóa trực tiếp từ YouTube Music (music/get_search_suggestions) khi gõ, và trung tâm khám phá khi chưa nhập gồm Xu hướng tìm kiếm 1 chạm, Nghe lại gần đây, Nghệ sĩ theo dõi/nổi bật, 12 thẻ thể loại ảnh bay và Gợi ý phát ngay.",
          en: "Overhauled SearchScreen & SearchViewModel: adds live YouTube Music autocomplete pills while typing (music/get_search_suggestions) plus a full idle discovery hub with trending search chips, Jump Back In recent plays, followed & featured artists, 12 floating genre cards, and Quick Play tracks.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Giữ kết nối Mussy Connect luôn ổn định khi rời màn hình Cài đặt (gỡ stopServer khỏi SettingsViewModel.onCleared) và bổ sung tự đóng bàn phím khi chọn gợi ý/nghệ sĩ/thể loại trên màn hình Tìm kiếm.",
          en: "Fixed Mussy Connect dropping when navigating away from Settings (removed stopServer from SettingsViewModel.onCleared) and added clean keyboard dismissal when tapping Search chips, genres, artists, or tracks.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.2`,
    assets: {
      exe: null,
      msi: null,
      apk: {
        name: "Mussy-v1.0.2-release.apk",
        url: `${GITHUB_RELEASES_URL}/download/android-v1.0.2/Mussy-v1.0.2-release.apk`,
        sizeBytes: 4_666_603,
        downloadCount: 0,
        format: "apk" as const,
      },
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.1",
    tag: "android-v1.0.1",
    publishedAt: "2027-01-01T10:25:00Z",
    title: {
      vi: "Mussy Android v1.0.1 — Vá triệt để Source error & Phát nhạc tức thì (~0.3s)",
      en: "Mussy Android v1.0.1 — Zero Source Error & Instant Track Loading (~0.3s)",
    },
    summary: {
      vi: "Khắc phục triệt để tình trạng bấm phát nhạc bị lỗi đỏ Source error hoặc quay tải quá lâu: tự khởi động sẵn WebPO ngầm ngay khi mở app, rút ngắn thời gian nhận link nhạc xuống ~0.3 giây và tự hồi phục chunk ngầm nếu YouTube ngắt giữa bài.",
      en: "Eliminated red Source error playback failures and slow track loads: pre-warms WebPO silently at startup, cuts warm stream resolution to ~0.3s, and seamlessly refreshes chunks mid-song on HTTP 403/410 or transient drops.",
    },
    highlights: [
      {
        vi: "Phát nhạc tức thì (~0.3s): khởi động sẵn WebPO ngầm khi mở app, kiểm tra EOF ngay lượt đầu (~120ms), gộp request trùng (singleflight) & đua song song ANDROID_VR 1.65.10 / IOS 20.14.2",
        en: "Instant ~0.3s track loading: silent startup WebPO pre-warming, 1-request EOF-first preflight (~120ms), singleflight deduplication & parallel ANDROID_VR 1.65.10 / IOS 20.14.2",
      },
      {
        vi: "Vá triệt để lỗi đỏ Source error giữa bài: lấy visitorData thật qua /sw.js_data + gửi serviceIntegrityDimensions.poToken + tự làm mới luồng ngầm ngay trong trình đọc chunk 512 KB khi gặp 403/410",
        en: "Zero mid-song Source errors: real /sw.js_data visitorData + serviceIntegrityDimensions.poToken + seamless mid-stream refresh inside the 512 KB chunk reader on HTTP 403/410",
      },
      {
        vi: "Tương thích 1:1 Đồng bộ Wi-Fi LAN QR & gói .mussy-sync.json với Mussy Desktop v1.0.35 + hỗ trợ cập nhật OTA 1 chạm từ v1.0.0",
        en: "1:1 Wi-Fi LAN QR & .mussy-sync.json sync parity with Mussy Desktop v1.0.35 + 1-tap OTA upgrade from v1.0.0",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Loại bỏ chuỗi thử 50–60+ request HTTP tuần tự và vòng lặp thử lại 3 lần (từng gây treo tới 66 giây): kiểm tra byte cuối EOF đầu tiên (~120ms), thoát ngay profile khi itag đầu bị 403, bỏ 2 client nhúng đã chết và đua song song ANDROID_VR 1.65.10 + IOS 20.14.2.",
          en: "Eliminated 50–60+ sequential HTTP probes and the triple 22s retry waterfall: probes EOF first (~120ms), aborts a profile on the first 403, drops dead embedded clients, and races ANDROID_VR 1.65.10 + IOS 20.14.2 in parallel.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Nâng cấp WebPO resolver: lấy visitorData thật qua /sw.js_data, truyền serviceIntegrityDimensions.poToken vào /player, tự dự phòng giữa token theo videoId và visitorData trên cùng URL giải mã, gộp request trùng bằng singleflight và pre-warm ngầm 1.2 giây sau khi mở app.",
          en: "Upgraded WebPO resolver: fetches real visitorData via /sw.js_data, passes serviceIntegrityDimensions.poToken to /player, falls back cleanly between videoId-bound and visitorData-bound pot tokens on the same deciphered URL, deduplicates concurrent resolves via singleflight, and pre-warms silently 1.2s after launch.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Bổ sung tự hồi phục mượt ngay trong trình đọc chunk 512 KB (MussyChunkedDataSource): tự chuyển sang WebPO và đọc tiếp đúng vị trí byte khi gặp HTTP 403/410 hoặc lỗi mạng tạm thời 5xx/socket giữa bài, chặn triệt để lỗi Source error trên ExoPlayer.",
          en: "Added seamless mid-stream recovery in MussyChunkedDataSource: automatically refreshes via WebPO and resumes at the exact byte offset on mid-song HTTP 403/410 or transient 5xx/socket errors, eliminating ExoPlayer Source errors.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.1`,
    assets: {
      exe: null,
      msi: null,
      apk: {
        name: "Mussy-v1.0.1-release.apk",
        url: `${GITHUB_RELEASES_URL}/download/android-v1.0.1/Mussy-v1.0.1-release.apk`,
        sizeBytes: 4_535_375,
        downloadCount: 0,
        format: "apk" as const,
      },
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.0",
    tag: "android-v1.0.0",
    publishedAt: "2027-01-01T08:30:00Z",
    title: {
      vi: "Mussy Android v1.0.0 — Bản Phát Hành Chính Thức (OTA 1 chạm, 120Hz & Lời đa nguồn)",
      en: "Mussy Android v1.0.0 — Official Release (1-Tap OTA, 120Hz & Multi-Source Lyrics)",
    },
    summary: {
      vi: "Bản phát hành chính thức v1.0.0 hoàn thiện toàn diện sau các bản thử nghiệm Beta: bổ sung hệ thống tự động thông báo & cập nhật 1 chạm trong app (OTA + thông báo nền 12h + xác thực SHA-256), tối ưu 120Hz thực sự và bộ máy Lời bài hát siêu chuẩn nhịp đa nguồn.",
      en: "Official v1.0.0 production release consolidating every Beta milestone: introduces 1-tap in-app OTA auto-updates (12h background alerts + SHA-256 verification), true 120Hz smoothness, and the parallel multi-source Ultra-Sync Lyrics engine.",
    },
    highlights: [
      {
        vi: "Tự động thông báo & cập nhật 1 chạm ngay trong ứng dụng (OTA tốc độ cao, xác thực SHA-256 & kiểm tra nền 12h)",
        en: "1-tap in-app OTA auto-updates (rate-limit-free manifest, SHA-256 verification & 12h background alerts)",
      },
      {
        vi: "Bộ máy Lời bài hát đa nguồn song song + tự bù Intro MV SponsorBlock, co giãn Slowed/Sped-Up, 1-Tap Anchor Sync & Bluetooth Sync",
        en: "Parallel multi-source lyrics engine + SponsorBlock MV auto-offset, Slowed/Sped-Up scaling, 1-Tap Anchor Sync & Bluetooth Sync",
      },
      {
        vi: "Kiến trúc 120Hz (0 recomposition nền động + ART Baseline Profile + Pre-resolve OPUS), biến hình Player & Sound Studio DSP 32-bit",
        en: "True 120Hz pipeline (zero-recomposition ambient + ART Baseline Profile + OPUS pre-resolve), Player Morph & 32-bit Sound Studio DSP",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Hệ thống tự động cập nhật OTA 1 chạm trong ứng dụng: tự kiểm tra manifest tốc độ cao mỗi lần mở app, hiện bảng cập nhật kèm % tải, xác thực SHA-256, tự tiếp tục cài đặt sau khi cấp quyền nguồn và gửi thông báo nền định kỳ mỗi 12 giờ qua WorkManager.",
          en: "1-tap in-app OTA Auto-Updater: checks a fast rate-limit-free manifest on launch, opens an inline update sheet with live progress & SHA-256 verification, auto-resumes install after granting source permission, and runs 12h background checks via WorkManager.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Đua song song đa nguồn lời bài hát (YouTube Music ANDROID_MUSIC Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube Captions json3 & Lyrics.ovh) + tự bù Intro MV qua SponsorBlock, co giãn nhịp Slowed/Sped-Up, nhấn giữ 1 chạm khóa nhịp (±0.05s) và tự bù trễ tai nghe Bluetooth (−180ms).",
          en: "Parallel multi-source lyrics race (YouTube Music ANDROID_MUSIC Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube json3 captions & Lyrics.ovh) plus SponsorBlock MV intro offset, Slowed/Sped-Up time-scaling, long-press 1-Tap Anchor Sync (±0.05s), and automatic Bluetooth latency sync (−180ms).",
        },
      },
      {
        category: "system",
        text: {
          vi: "Tối ưu 120Hz toàn app: khử hoàn toàn recompose nền động/Aurora/sóng nhạc, tách luồng PlaybackProgress, Coil3 cache 128 MB, tự pre-resolve luồng OPUS bài kế tiếp và nhúng sẵn ART Baseline Profile (baseline.prof) trong bản Release ký số tối ưu R8.",
          en: "App-wide 120Hz architecture: zero-recomposition ambient/aurora/waveform, decoupled PlaybackProgress flow, 128 MB Coil3 cache, automatic next-track OPUS pre-resolution, and embedded ART Baseline Profile inside the signed R8 Release APK.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Biến hình ảnh bìa & khung kính MiniPlayer↔Player có lò xo (SharedTransitionLayout + Predictive Back Android 14–16), màu nhấn thích ứng WCAG, vuốt dòng bài hát (Phát tiếp / Thích), 12 thẻ thể loại 3 ảnh bay GPU, Sound Studio DSP 32-bit, Recap Studio, Đồng bộ LAN QR + JSON, 4 Widget Glance & Android Auto.",
          en: "Spring Shared Element MiniPlayer↔Player morphing (SharedTransitionLayout + Android 14–16 Predictive Back), WCAG Dynamic Accent, swipeable track rows, 12 GPU floating 3-cover genre cards, 32-bit Sound Studio DSP, Recap Studio, Wi-Fi LAN QR + JSON sync, 4 Glance Widgets & Android Auto.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Tổng hợp toàn bộ bản vá ổn định từ chu kỳ Beta: sửa lỗi kẹt khi bấm Trang chủ từ Cài đặt, loại bỏ lỗi hủy tìm kiếm khi gõ nhanh, chống chồng màn hình khi bấm chuyển tab liên tục và chặn bản karaoke lệch độ dài thắng bản khớp nhịp.",
          en: "Includes all stability fixes from the Beta cycle: resolved Settings-to-Home navigation lock, eliminated rapid-typing search cancellation flashes, stopped rapid tab-switch screen stacking, and prevented mismatched-duration karaoke from outranking exact-sync lyrics.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.0`,
    assets: {
      exe: null,
      msi: null,
      apk: {
        name: "Mussy-v1.0.0-release.apk",
        url: `${GITHUB_RELEASES_URL}/download/android-v1.0.0/Mussy-v1.0.0-release.apk`,
        sizeBytes: 4_524_987,
        downloadCount: 0,
        format: "apk" as const,
      },
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "0.9.0-beta",
    tag: "v0.9.0-beta",
    publishedAt: "2026-12-31T21:15:00Z",
    title: {
      vi: "Beta v0.9.0-beta — Lời bài hát siêu chuẩn nhịp đa nguồn, Tự bù MV & Bluetooth Sync",
      en: "Beta v0.9.0-beta — Multi-Source Ultra-Sync Lyrics, MV Auto-Offset & Bluetooth Sync",
    },
    summary: {
      vi: "Bản thử nghiệm đại tu toàn bộ bộ máy Lời bài hát (nay đã tích hợp vào bản chính thức v1.0.0): đua song song đa nguồn, tự bù intro MV SponsorBlock, co giãn nhịp Slowed/Sped-Up, 1-Tap Anchor Sync và tự bù trễ tai nghe Bluetooth.",
      en: "Beta lyrics engine overhaul (now consolidated into official v1.0.0): parallel multi-source race, SponsorBlock MV intro offset, Slowed/Sped-Up proportional time-scaling, long-press 1-Tap Anchor Sync, and automatic Bluetooth latency compensation.",
    },
    highlights: [
      {
        vi: "Đua song song đa nguồn (YouTube Music Timed Lyrics, LRCLIB, NetEase, YouTube CC & Lyrics.ovh)",
        en: "Parallel multi-source race (YouTube Music Timed Lyrics, LRCLIB, NetEase, YouTube CC & Lyrics.ovh)",
      },
      {
        vi: "Tự bù lệch Intro MV qua SponsorBlock & tự co giãn tỷ lệ nhịp cho nhạc Slowed / Sped Up / Nightcore",
        en: "Automatic SponsorBlock MV intro offset & proportional timeScale for Slowed / Sped Up / Nightcore",
      },
      {
        vi: "Khớp nhịp 1 chạm (1-Tap Anchor Sync ±0.05s) & tự bù trễ tai nghe Bluetooth (−180ms)",
        en: "Long-press 1-Tap Anchor Sync (±0.05s) & automatic Bluetooth latency sync (−180ms)",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Đua song song đa nguồn lời bài hát (YouTube Music ANDROID_MUSIC Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube TimedText Captions json3 & Lyrics.ovh) với bảng điểm ưu tiên độ khớp nhịp và độ dài ≤ 2s.",
          en: "Parallel multi-source lyrics engine (YouTube Music ANDROID_MUSIC Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube TimedText json3 captions & Lyrics.ovh) ranked globally for exact sync and ≤2s duration accuracy.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Khớp nhịp 1 chạm (1-Tap Anchor Sync): nhấn giữ câu ca sĩ đang hát → bấm Khớp ngay để khóa nhịp chính xác tới 0.05s (±45s), kèm thanh chỉnh tinh ±0.1s/±0.5s và chế độ Tự cuộn cho lời phẳng.",
          en: "1-Tap Anchor Sync: long-press the lyric line being sung to lock beat to 0.05s precision (±45s), paired with ±0.1s/±0.5s steppers and Auto-Pace scroll for plain lyrics.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Tự phát hiện đầu ra tai nghe/loa Bluetooth (A2DP/BLE) để lùi lời bài hát bù trễ không dây (−180ms mặc định, tùy chỉnh 100–350ms trong Cài đặt).",
          en: "Automatic Bluetooth A2DP/BLE output monitoring for wireless latency lyrics compensation (−180ms default, configurable 100–350ms in Settings).",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Khắc phục tình trạng bản karaoke YRC lệch độ dài 15s thắng bản LRC khớp nhịp và sửa trôi nhịp trên nhạc Slowed/Sped-Up.",
          en: "Fixed 15s-mismatched YRC karaoke outranking exact-duration LRC and fixed progressive drift on Slowed/Sped-Up tracks.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.0`,
    assets: {
      exe: null,
      msi: null,
      apk: null,
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "0.8.0-beta",
    tag: "v0.8.0-beta",
    publishedAt: "2026-12-31T14:25:00Z",
    title: {
      vi: "Beta v0.8.0-beta — Siêu mượt 120Hz, Biến hình Trình phát & Màu nhấn thích ứng",
      en: "Beta v0.8.0-beta — 120Hz Performance, Player Morph & Dynamic Accent",
    },
    summary: {
      vi: "Bản thử nghiệm đại tu độ mượt 120Hz (nay đã tích hợp vào bản chính thức v1.0.0): nền động 0 recomposition, ART Baseline Profile, biến hình bìa nhạc MiniPlayer↔Player, màu nhấn WCAG, vuốt dòng nhạc và nút Thả tim màn khóa.",
      en: "Beta 120Hz performance upgrade (now consolidated into official v1.0.0): zero-recomposition ambient/waveform, ART Baseline Profile, Shared Element Player Morph, WCAG Dynamic Accent, swipeable track rows, and lockscreen Like.",
    },
    highlights: [
      {
        vi: "Kiến trúc 120Hz: 0 recomposition nền động/sóng nhạc, pre-resolve OPUS bài kế tiếp & ART Baseline Profile",
        en: "True 120Hz architecture: zero-recomposition ambient/waveform, next-track OPUS pre-resolve & ART Baseline Profile",
      },
      {
        vi: "Biến hình ảnh bìa & khung kính MiniPlayer↔Player có lò xo, kéo đóng theo tay & Predictive Back Android 14–16",
        en: "Spring Shared Element MiniPlayer↔Player morphing, live drag-to-dismiss & Android 14–16 Predictive Back",
      },
      {
        vi: "Màu nhấn thích ứng WCAG, vuốt dòng bài hát (Phát tiếp / Thích), Pull-to-Refresh & nút Tim màn khóa",
        en: "WCAG Dynamic Accent, swipeable track actions (Play Next / Like), Pull-to-Refresh & lockscreen Like action",
      },
    ],
    changes: [
      {
        category: "system",
        text: {
          vi: "Khử hoàn toàn recompose 60–120Hz trên AmbientTrackBackdrop, LiquidAuroraOverlay và MiniAudioWaveform, tách PlaybackProgress flow, cấu hình Coil3 128 MB + pre-resolve OPUS + ART Baseline Profile.",
          en: "Eliminated 60–120Hz recomposition loops across ambient/aurora/waveform, decoupled PlaybackProgress flow, configured 128 MB Coil3 cache, OPUS pre-resolution, and embedded ART Baseline Profile.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Hiệu ứng biến hình ảnh bìa & khung kính (SharedTransitionLayout) giữa MiniPlayer và Trình phát đầy đủ, kéo xuống đóng mượt và hỗ trợ Predictive Back Android 14–16.",
          en: "Spring Shared Element cover & container morphing between MiniPlayer and Expanded Player, live drag-to-dismiss physics, and native Android 14–16 Predictive Back.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Màu nhấn thích ứng WCAG theo ảnh bìa, cử chỉ vuốt dòng bài hát (Phát tiếp / Thích kèm haptic), tim nảy lò xo, Pull-to-Refresh và nút Thả tim trên Thông báo / Màn hình khóa.",
          en: "WCAG artwork Dynamic Accent, swipeable track rows with haptics, spring-pop heart animation, Pull-to-Refresh, and Media3 notification/lockscreen Like action.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi kẹt khi bấm Trang chủ từ màn Cài đặt và vá lỗi hiện thông báo hủy coroutine khi gõ tìm kiếm nhanh.",
          en: "Fixed navigation getting stuck when tapping Home from Settings and eliminated cancellation flash errors during rapid search input.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.0`,
    assets: {
      exe: null,
      msi: null,
      apk: null,
    },
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "0.7.0-beta",
    tag: "v0.7.0-beta",
    publishedAt: "2026-12-31T10:10:00Z",
    title: {
      vi: "Beta v0.7.0-beta — Chọn gu lần đầu, 12 Thẻ thể loại bay, Sound Studio & Recap",
      en: "Beta v0.7.0-beta — Taste Onboarding, Floating Genre Cards, Sound Studio & Recap",
    },
    summary: {
      vi: "Bản thử nghiệm nền tảng Android Native Kotlin + Jetpack Compose + Media3 (nay đã hoàn thiện thành bản chính thức v1.0.0): chọn gu nghe nhạc 3 bước, 12 thẻ thể loại 3 ảnh bay GPU, chuyển trang lướt ngang, Sound Studio DSP 32-bit và Recap Studio.",
      en: "Foundational native Android beta built in Kotlin, Jetpack Compose & Media3 (now graduated into official v1.0.0): 3-step taste onboarding, 12 GPU floating cover genre cards, horizontal slide transitions, 32-bit Sound Studio DSP, and Recap Studio.",
    },
    highlights: [
      {
        vi: "Chọn gu nghệ sĩ, thể loại & 3–5 bài hát yêu thích lần đầu để tự sắp xếp mục Nghe nhanh",
        en: "First-run taste picker (artists, genres & 3–5 favorite tracks) that auto-arranges Quick Picks",
      },
      {
        vi: "12 thẻ thể loại 3 ảnh bìa bay bồng đa tầng trên GPU & hiệu ứng chuyển trang lướt ngang toàn khung",
        en: "12 multi-layer GPU floating cover genre cards & full-width horizontal slide page transitions",
      },
      {
        vi: "Sound Studio DSP 32-bit, Recap Studio, Đồng bộ LAN/JSON, Car Mode & 4 Widget màn hình chính",
        en: "32-bit Sound Studio DSP, Recap Studio, LAN/JSON Sync, Car Mode & 4 Home Widgets",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Chọn gu âm nhạc lần đầu (3 bước), đồng bộ tài khoản YouTube Music 2 chiều, Sound Studio DSP 32-bit (Reverb, Stereo Delay, 10-Band EQ, AutoEQ, Crossfade), Recap Studio, Đồng bộ LAN QR & 4 Widget Glance.",
          en: "3-step first-run Taste Onboarding, two-way YouTube Music sync, 32-bit Sound Studio DSP (Reverb, Stereo Delay, 10-Band EQ, AutoEQ, Crossfade), Recap Studio, Wi-Fi LAN QR sync & 4 Glance Widgets.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thẻ thể loại 3 ảnh bìa bay đa tầng trên GPU, hiệu ứng chuyển trang lướt ngang (230–260ms), vòng chỉnh độ đục/độ nhòe kính và Skeleton Loader toàn app.",
          en: "Multi-layer GPU floating 3-cover genre cards, horizontal slide transitions (230–260ms), circular opacity/blur dials, and app-wide Skeleton loading.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa triệt để lỗi chồng nhiều màn hình trong suốt khi bấm chuyển tab liên tục và lọc sạch hồ sơ cá nhân khỏi kết quả tìm kiếm nghệ sĩ.",
          en: "Eliminated transparent screen stacking during rapid tab switching and filtered user profile channels out of artist search results.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/android-v1.0.0`,
    assets: {
      exe: null,
      msi: null,
      apk: null,
    },
    totalDownloads: 0,
    isLatest: false,
  },
];

function buildDefaultAssets(version: string) {
  const tag = `v${version}`;
  return {
    exe: {
      name: `Mussy_${version}_x64-setup.exe`,
      url: `${GITHUB_RELEASES_URL}/download/${tag}/Mussy_${version}_x64-setup.exe`,
      sizeBytes: null,
      downloadCount: 0,
      format: "exe" as const,
    },
    msi: {
      name: `Mussy_${version}_x64_en-US.msi`,
      url: `${GITHUB_RELEASES_URL}/download/${tag}/Mussy_${version}_x64_en-US.msi`,
      sizeBytes: null,
      downloadCount: 0,
      format: "msi" as const,
    },
  };
}

export const CURATED_RELEASES: ReleaseEntry[] = [
  {
    version: "1.0.38",
    tag: "v1.0.38",
    publishedAt: "2027-01-02T04:35:00Z",
    title: {
      vi: "Gợi ý phát ngay theo gu cá nhân (3 bước), Sóng nhạc nút Play & Hiệu ứng chuyển bài mượt",
      en: "Personalized Quick Play (3-Step Taste Picker), Wave Play Loader & Smooth Track Transitions",
    },
    summary: {
      vi: "Đưa hệ thống Chọn gu âm nhạc 3 bước (Nghệ sĩ → 12 Thể loại → 3–5 bài hát tủ) lên Mussy Desktop để tự sắp xếp mục Nghe nhanh, Gợi ý phát ngay, Nghệ sĩ hợp gu và Thể loại theo đúng sở thích cá nhân thay vì ngẫu nhiên; đồng thời nâng cấp hiệu ứng chuyển bài với Breathing Cover, tách pha chữ 45ms/85ms, chuyển lời mượt và thay vòng xoay nút Play bằng sóng nhạc 3 thanh giống điện thoại.",
      en: "Brings the 3-step Taste Picker (Artists → 12 Genres → 3–5 favorite tracks) to Mussy Desktop so Quick Picks, Quick Play, Artists & Genres follow your personal taste instead of random order, paired with Breathing Cover, 45ms/85ms metadata stagger, smooth lyrics transitions, and a 3-bar audio wave Play loader matching Android.",
    },
    highlights: [
      {
        vi: "Chọn gu âm nhạc 3 bước & Gợi ý phát ngay chuẩn gu (không lấy ngẫu nhiên): tự tìm và xếp hạng theo nghệ sĩ, thể loại và 3–5 bài hát yêu thích trên Trang chủ, Tìm kiếm và Khám phá",
        en: "3-Step Taste Picker & personalized Quick Play (never random): ranks tracks strictly from your favorite artists, genres & 3–5 go-to songs across Home, Search & Explore",
      },
      {
        vi: "Sóng nhạc 3 thanh (MussyWaveLoader) thay vòng xoay tải ở toàn bộ nút Play trên Thanh phát, Trình phát đầy đủ, Widget nổi và Lời bài hát — kèm nút Play/Pause đổi bo góc mềm hình tròn ↔ squircle",
        en: "3-bar audio wave loader (MussyWaveLoader) replaces circular spinners on every Play button across PlayerDock, ExpandedPlayer, Desktop Widgets & Lyrics, plus smooth circle ↔ squircle Play morphing",
      },
      {
        vi: "Hiệu ứng chuyển bài & chuyển lời mượt: Breathing Cover khi Pause/Play, tách pha chữ 0ms/45ms/85ms, Elastic Scrubber giãn dày mượt và lời bài hát cũ mờ tan lên trên khi sang bài mới",
        en: "Fluid track & lyrics transitions: Breathing Cover on Pause/Play, 0ms/45ms/85ms metadata stagger, Elastic Scrubber expansion, and outgoing lyrics dissolving smoothly upward on track switch",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm hệ thống sở thích cá nhân trên Desktop (taste-profile.ts + TasteOnboardingModal.tsx + user-library-store.ts + DesktopSyncBridge.tsx): chọn nghệ sĩ (tìm live), 12 thể loại & 3–5 bài tủ, tự nạp ứng viên YouTube Music theo gu và xếp hạng tất định cho Nghe nhanh (HomeView) và Gợi ý phát ngay / Nghệ sĩ hợp gu / Thể loại (SearchExperience + ExploreView).",
          en: "Added Desktop Personal Taste system (taste-profile.ts + TasteOnboardingModal.tsx + user-library-store.ts + DesktopSyncBridge.tsx): 3-step picker for artists (with live search), 12 genres & 3–5 favorite tracks, warming tailored YouTube Music candidates to rank Home Quick Picks, Search Quick Play, Artists & Genres.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thêm sóng nhạc 3 thanh MussyWaveLoader thay toàn bộ vòng xoay tròn ở nút Play (PlayerDock, ExpandedPlayer, WidgetPage, LyricsPanelView), kèm morph bo góc tròn ↔ squircle và Elastic Scrubber giãn dày mượt.",
          en: "Added 3-bar MussyWaveLoader replacing circular spinners on all Play buttons (PlayerDock, ExpandedPlayer, WidgetPage, LyricsPanelView), paired with circle ↔ squircle morphing and an Elastic Scrubber.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp chuyển động trình phát & lời bài hát (ExpandedPlayer.tsx + LyricsPanelView.tsx + globals.css): Breathing Cover khi Pause/Play, tách pha chữ 45ms/85ms và chuyển lời bài hát mượt không trắng khung.",
          en: "Upgraded player & lyrics motion (ExpandedPlayer.tsx + LyricsPanelView.tsx + globals.css): Breathing Cover on Pause/Play, 45ms/85ms metadata stagger & smooth directional lyrics track transitions.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.38`,
    assets: buildDefaultAssets("1.0.38"),
    totalDownloads: 0,
    isLatest: true,
  },
  {
    version: "1.0.37",
    tag: "v1.0.37",
    publishedAt: "2027-01-01T19:50:00Z",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.37`,
    assets: buildDefaultAssets("1.0.37"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.36",
    tag: "v1.0.36",
    publishedAt: "2027-01-01T11:36:00Z",
    title: {
      vi: "Mussy Connect — Nhập mã PIN 6 số không cần IP & Phát tiếp nhạc tức thời 2 chiều với Android",
      en: "Mussy Connect — Zero-IP 6-Digit PIN Pairing & Instant Two-Way Playback Handoff with Android",
    },
    summary: {
      vi: "Nâng cấp kết nối PC ↔ Điện thoại thành Mussy Connect: tự tìm thiết bị Mussy trong mạng Wi-Fi qua UDP để ghép đôi chỉ bằng mã PIN 6 số hoặc quét QR trên Android, tự động phát tiếp bài đang nghe đúng mili-giây theo thời gian thực kèm nút chuyển loa 1 chạm, đồng thời sửa lỗi nút xám tàng hình trên hộp thoại LAN.",
      en: "Upgrades PC ↔ Phone connectivity into Mussy Connect: zero-config UDP LAN discovery lets you pair using only a 6-digit PIN or Android's built-in QR scanner, picks up active phone playback at the exact millisecond with 1-tap speaker handoff, and fixes the invisible gray button in the LAN modal.",
    },
    highlights: [
      {
        vi: "Nhập mã PIN 6 số là nối, không cần gõ IP:Port — tự quét thiết bị Mussy cùng Wi-Fi qua UDP (cổng 45679), hỗ trợ chọn nhanh thiết bị hoặc quét QR trực tiếp từ Mussy Android v1.0.2",
        en: "Zero-IP 6-digit PIN pairing: automatically discovers Mussy devices on your Wi-Fi via UDP (port 45679) with quick device chips and direct QR scanning from Mussy Android v1.0.2",
      },
      {
        vi: "Phát tiếp & đồng bộ nhạc tức thời 2 chiều: điện thoại đang nghe bài gì thì máy tính tự nhận và phát tiếp đúng giây đang dở (bù độ trễ mạng), tự tạm dừng loa bên kia tránh phát đè & nút kết nối nhanh trên thanh tiêu đề",
        en: "Real-time two-way playback handoff: PC picks up your phone's current track & position with latency compensation, auto-pauses the other speaker to avoid dual-playback echo & adds a live Connect pill in the TitleBar",
      },
      {
        vi: "Sửa dứt điểm lỗi nút xám mất chữ trong hộp thoại LAN Sync (đổi sang đúng token --bg-canvas / --cta-primary-bg / --cta-primary-ink) và tự bật cổng LAN khi mở cửa sổ",
        en: "Fixed the invisible gray CTA button in the LAN Sync modal (migrated to valid --cta-primary-bg / --cta-primary-ink tokens) and auto-starts LAN discovery on open",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung giao thức Mussy Connect trong lõi Rust (lan_sync.rs): UDP discovery cổng 45679 (không phát PIN ra mạng), các endpoint ghép đôi 2 chiều /info, /pair, /unpair, /playback, /control cùng 7 lệnh Tauri mới để ghép PIN 6 số và phát tiếp nhạc tức thời.",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.36`,
    assets: buildDefaultAssets("1.0.36"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.35",
    tag: "v1.0.35",
    publishedAt: "2027-01-01T10:25:00Z",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.35`,
    assets: buildDefaultAssets("1.0.35"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.34",
    tag: "v1.0.34",
    publishedAt: "2026-12-30T07:35:00Z",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.34`,
    assets: buildDefaultAssets("1.0.34"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.33",
    tag: "v1.0.33",
    publishedAt: "2026-12-30T04:40:00Z",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.33`,
    assets: buildDefaultAssets("1.0.33"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.32",
    tag: "v1.0.32",
    publishedAt: "2026-12-29T19:55:00Z",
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
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.32`,
    assets: buildDefaultAssets("1.0.32"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.31",
    tag: "v1.0.31",
    publishedAt: "2026-12-08T17:45:00Z",
    title: {
      vi: "Nhật ký cập nhật (Changelog) trong ứng dụng & Xem nhanh Có gì mới khi nâng cấp",
      en: "In-App Release Changelog, What's New Modal & Update Banner Release Notes",
    },
    summary: {
      vi: "Xem trọn bộ lịch sử thay đổi song ngữ Việt–Anh ngay trong ứng dụng Mussy Desktop, xem trước ghi chú cập nhật trên banner báo update và tự hiện tóm tắt Có gì mới sau mỗi lần nâng cấp.",
      en: "Browse full bilingual release changelogs directly inside Mussy Desktop, preview incoming update notes on the Update Banner, and see a one-time What's New summary after upgrading.",
    },
    highlights: [
      {
        vi: "Modal Nhật ký cập nhật ngay trong Cài đặt & thẻ Giới thiệu, lọc nhanh theo danh mục",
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
          vi: "Bổ sung Modal Nhật ký cập nhật (ChangelogModal, tách chunk lazy) với bộ lọc Tính năng mới / Giao diện / Sửa lỗi / Hệ thống và nút mở nhanh trong Cài đặt → Cập nhật ứng dụng & thẻ Giới thiệu.",
          en: "Added a lazy-loaded ChangelogModal with category filter tabs accessible from Settings → Application Updates and the About version badge.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Hiển thị tóm tắt nội dung cập nhật ngay trên UpdateBanner và mục Cập nhật trong Cài đặt, kèm tự động mở modal Có gì mới một lần khi vừa nâng cấp phiên bản.",
          en: "Surfaced parsed release notes directly in UpdateBanner and Settings, plus a one-time automatic What's New modal after upgrading.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.31`,
    assets: buildDefaultAssets("1.0.31"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.30",
    tag: "v1.0.30",
    publishedAt: "2026-12-08T17:06:07Z",
    title: {
      vi: "Lõi âm thanh Pure-Rust WASAPI & DSP, Đóng băng WebView2 dưới Tray & Tối ưu RAM/GPU",
      en: "Pure-Rust Native WASAPI Audio & DSP Engine, WebView2 Tray Suspension & GPU/RAM Optimization",
    },
    summary: {
      vi: "Chuyển toàn bộ giải mã nhạc, Sound Studio DSP và phát nền sang lõi Rust (Symphonia + CPAL WASAPI), cho phép Windows đóng băng hoàn toàn WebView2 khi thu gọn xuống System Tray và cắt mạnh mức ăn GPU/RAM.",
      en: "Moved audio decoding, full Sound Studio DSP, and background queue playback into pure Rust (Symphonia + CPAL WASAPI), enabling true Windows WebView2 suspension in the System Tray and slashing GPU/RAM usage.",
    },
    highlights: [
      {
        vi: "Phát nhạc thuần Rust WASAPI (MP3, FLAC, WAV, OGG, M4A/AAC) kèm đủ 10-band EQ, 8D, Reverb, Delay & Limiter",
        en: "Pure-Rust WASAPI playback (MP3, FLAC, WAV, OGG, M4A/AAC) with full 10-band EQ, 8D, Reverb, Delay & Limiter DSP",
      },
      {
        vi: "Đóng băng WebView2 thật sự (TrySuspend + Low Memory) khi ẩn xuống Tray — SMTC, Tray & Hotkeys chạy thẳng qua Rust",
        en: "True Windows WebView2 TrySuspend + Low Memory mode in System Tray with direct Rust SMTC, Tray & Hotkey control",
      },
      {
        vi: "Bake ảnh nền ambient 1 lần/bài thay blur 60fps, lazy-split bundle & hủy cửa sổ phụ khi đóng",
        en: "Once-per-track baked ambient backdrops replacing 60fps live blur, React.lazy code-splitting, and full overlay window teardown",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Xây dựng lõi phát nhạc thuần Rust (Symphonia + CPAL WASAPI) hỗ trợ đọc HTTP Range theo chunk 256 KB (~6 MB LRU), crossfade equal-power, tự bỏ qua SponsorBlock và tự chuyển bài khi ẩn nền.",
          en: "Built a pure-Rust audio playback engine (Symphonia + CPAL WASAPI) with bounded 256 KB HTTP Range caching (~6 MB LRU), equal-power crossfade, autonomous SponsorBlock skipping, and background queue advancement.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Chuyển toàn bộ bộ xử lý Sound Studio DSP (Preamp, 10-band Peaking EQ, Spatial Width, Balance, 8D Binaural, Stereo Delay, 4 preset Reverb, Soft Compressor/Limiter) xuống Rust thời gian thực.",
          en: "Ported the full Sound Studio DSP chain (Preamp, 10-band Peaking EQ, Spatial Width, Balance, 8D Binaural, Stereo Delay, 4 Reverb presets, Soft Compressor/Limiter) to real-time Rust processing.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Kích hoạt chế độ Low Memory + TrySuspend của Edge WebView2 khi thu cửa sổ chính xuống System Tray, tự đánh thức và đồng bộ lại trạng thái khi mở lại hoặc fallback sang HTML5/YouTube IFrame.",
          en: "Enabled Windows WebView2 Low Memory Target Level + TrySuspend when minimizing to System Tray, with automatic wake-and-resync on window restore or HTML5/YouTube IFrame fallback.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thay thế lớp filter blur 60fps bằng texture 64×64 bake 1 lần mỗi bài hát, tách bundle bằng React.lazy (cô lập Widget/Mini Lyrics/Settings) và ưu tiên resolve stream từ Rust trước khi nạp youtubei.js.",
          en: "Replaced continuous 60fps CSS blur animations with once-per-track 64×64 baked canvas textures, lazy-split secondary routes and overlays, and prioritized Rust stream resolution before importing youtubei.js.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.30`,
    assets: buildDefaultAssets("1.0.30"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.29",
    tag: "v1.0.29",
    publishedAt: "2026-12-07T18:44:03Z",
    title: {
      vi: "Lời Karaoke chạy từng chữ 60fps, Tự lưu vị trí khi tắt app & Đồng bộ 2 chiều YT Music",
      en: "60fps Word-by-Word Karaoke Lyrics, Abrupt-Close Resume & 2-Way YT Music Sync",
    },
    summary: {
      vi: "Ra mắt lời bài hát kiểu Karaoke quét mượt từng chữ 60fps, tự động lưu lại đúng giây đang nghe kể cả khi tắt app đột ngột và đồng bộ lịch sử nghe + nút Thích hai chiều với YouTube Music.",
      en: "Introduced 60fps word-level Karaoke lyric sweep, automatic playback position recovery across abrupt exits, and auth-gated YouTube Music watchtime & two-way Like sync.",
    },
    highlights: [
      {
        vi: "Karaoke chạy từng chữ 60fps (hỗ trợ YRC/ELRC chuẩn từng từ + nội suy thông minh cho LRC thường)",
        en: "60fps word-by-word Karaoke sweep supporting exact YRC/ELRC word timings and smart LRC estimation",
      },
      {
        vi: "Tự động lưu lại bài hát và đúng vị trí giây đang nghe khi đóng app hoặc mất điện đột ngột",
        en: "Automatic session & timestamp persistence so playback resumes cleanly even after abrupt closure",
      },
      {
        vi: "Đồng bộ lịch sử nghe (watchtime) & nút Thích 2 chiều trực tiếp về tài khoản YouTube Music",
        en: "Auth-gated YouTube Music watchtime reporting and reliable two-way Like synchronization",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung chế độ Karaoke chạy từng chữ 60fps ở cả Trình phát mở rộng và Mini Lyrics nổi, hỗ trợ nguồn lời YRC (NetEase) và tự ước lượng nhịp chữ cho LRC tiêu chuẩn.",
          en: "Added 60fps word-level Karaoke lyrics across Expanded Player and floating Mini Lyrics with NetEase YRC support and smart word-timing estimation.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Tự động lưu trạng thái hàng chờ và vị trí giây phát định kỳ 2 giây cũng như ngay khi tua, ẩn cửa sổ hoặc thoát đột ngột để mở lại nghe tiếp đúng chỗ.",
          en: "Persisted active queue and playback timestamp continuously and on blur/seek/close so reopening resumes right where you left off.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Đồng bộ lượt nghe (watchtime) và thao tác Thích/Bỏ thích 2 chiều an toàn khi đã đăng nhập YouTube Music.",
          en: "Implemented auth-gated YouTube Music watchtime playback tracking and two-way Like synchronization in the Rust backend.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.29`,
    assets: buildDefaultAssets("1.0.29"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.28",
    tag: "v1.0.28",
    publishedAt: "2026-12-06T18:54:27Z",
    title: {
      vi: "Thiết kế lại Thư viện (Library Hub), Chi tiết Playlist & Ghim playlist ở Sidebar",
      en: "Redesigned Library Hub, Playlist Detail View & Sidebar Playlist Placement",
    },
    summary: {
      vi: "Làm mới hoàn toàn không gian Thư viện với ảnh bìa ghép 4 ô (Artwork Mosaic), trang chi tiết playlist hỗ trợ đổi tên/thêm nhanh bài hát và đưa nút tạo + ghim playlist ngay trong Sidebar.",
      en: "Redesigned the Library Hub with 2×2 artwork mosaics, a full Playlist Detail workspace for renaming and quick-adding tracks, and streamlined Sidebar playlist shortcuts.",
    },
    highlights: [
      {
        vi: "Library Hub bố cục gọn sạch cùng ảnh bìa ghép 4 ô (Artwork Mosaic) tự động",
        en: "Cleaner Library Hub overview with automatic 2×2 artwork mosaic covers",
      },
      {
        vi: "Trang chi tiết Playlist hỗ trợ đổi tên, thêm nhanh bài từ thư viện & lưu bản sao từ YT Music",
        en: "Dedicated Playlist Detail page with rename, quick-add from library, and local copy from YT Music playlists",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thiết kế lại LibraryView theo bố cục Hub hiện đại, bổ sung ảnh ghép 4 bìa bài hát cho danh sách phát và gom gọn nút Tạo danh sách phát vào mục Thư viện trên Sidebar.",
          en: "Redesigned LibraryView with a structured Hub layout, 2×2 playlist artwork mosaics, and Create/Pinned playlists nested cleanly inside Sidebar Library.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Thêm màn hình chi tiết playlist (?playlist=id) cho phép đổi tên, tìm & thêm nhanh bài hát từ thư viện cá nhân, xóa từng bài và sao chép playlist đồng bộ từ YouTube Music.",
          en: "Added Playlist Detail view (?playlist=id) with inline rename, quick-add track drawer, removal controls, and saving synced YouTube Music playlists locally.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.28`,
    assets: buildDefaultAssets("1.0.28"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.27",
    tag: "v1.0.27",
    publishedAt: "2026-12-06T15:47:00Z",
    title: {
      vi: "Hiển thị Năm phát hành, Tìm kiếm phân trang \"Tìm thêm\" & Đủ đĩa đơn Nghệ sĩ",
      en: "Release Years, Paginated Search Load-More & Full Artist Singles Discography",
    },
    summary: {
      vi: "Bổ sung năm phát hành cho bài hát và album, bỏ giới hạn 12 kết quả tìm kiếm bằng nút Tìm thêm phân trang thật từ YouTube Music và hiển thị đầy đủ danh sách đĩa đơn ở trang Nghệ sĩ.",
      en: "Added release year metadata across tracks and albums, removed the 12-result search cap with live paginated Load More, and surfaced complete Artist singles shelves.",
    },
    highlights: [
      {
        vi: "Tìm kiếm phân trang vô hạn với nút \"Tìm thêm\" tải trực tiếp continuation token từ YT Music",
        en: "Paginated search with live Load More continuation tokens beyond the previous 12-track cap",
      },
      {
        vi: "Hiển thị năm phát hành chuẩn xác trên thẻ Album, Đĩa đơn và kết quả tìm kiếm",
        en: "Accurate release year metadata on Albums, Singles, and Search results",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Hỗ trợ phân trang tìm kiếm thực (ytm_search_paged) và nút Tìm thêm giúp duyệt sâu kho nhạc thay vì bị cắt ở 12 bài đầu.",
          en: "Implemented paginated YouTube Music search (ytm_search_paged) with Load More support.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Tách chuẩn năm phát hành khỏi tiêu đề album, phân loại đúng kệ Đĩa đơn (Singles) ở trang Nghệ sĩ và cải thiện hành vi cuộn trang Album.",
          en: "Separated release year tokens from album subtitles, improved Artist singles shelf classification, and polished Album view scrolling.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.27`,
    assets: buildDefaultAssets("1.0.27"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.26",
    tag: "v1.0.26",
    publishedAt: "2026-12-06T14:46:25Z",
    title: {
      vi: "Tùy biến thanh trượt Kính mờ/Khung viền & Hiệu ứng chuyển trang mượt",
      en: "Customizable Glass/Frame Sliders & Smooth Page/Overlay Choreography",
    },
    summary: {
      vi: "Cho phép tự chỉnh phong cách bề mặt (Glass/Frosted/Outline/Matte), độ trong suốt, độ mờ kính và kiểu chuyển động giao diện ngay trong Cài đặt.",
      en: "Added live sliders for surface opacity, glass blur, frame presets (Glass/Frosted/Outline/Matte), and selectable page/overlay motion styles in Settings.",
    },
    highlights: [
      {
        vi: "Tùy chỉnh trực tiếp kiểu khung, độ trong suốt (15–100%) và độ mờ kính (0–32px)",
        en: "Live frame style presets with surface opacity (15–100%) and glass blur (0–32px) sliders",
      },
      {
        vi: "3 chế độ chuyển động giao diện (Mượt mà / Sống động / Tối giản) cho trang & popup",
        en: "Three motion styles (Smooth, Expressive, Minimal) for pages, drawers, and overlays",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thêm Appearance & Frame Studio trong Cài đặt cho phép chỉnh bề mặt kính, độ đục, độ blur và nút khôi phục mặc định 1 chạm.",
          en: "Added Appearance & Frame Studio controls for surface style, opacity, glass blur, and one-click reset.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Đồng bộ hiệu ứng chuyển cảnh mượt mà cho route, banner thông báo, popover và các overlay.",
          en: "Unified smooth transitions across route changes, banners, popovers, and modal overlays.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.26`,
    assets: buildDefaultAssets("1.0.26"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.25",
    tag: "v1.0.25",
    publishedAt: "2026-12-06T14:09:52Z",
    title: {
      vi: "Cài đặt 2 cột mới, Background Studio & Chế độ tối ưu máy yếu",
      en: "2-Column Settings Redesign, Background Studio & Low-End PC Profile",
    },
    summary: {
      vi: "Sắp xếp lại toàn bộ trang Cài đặt theo bố cục 2 cột có tìm kiếm nhanh, bổ sung Background Studio (Động / Tĩnh / Đơn sắc) và hồ sơ tối ưu 1 chạm cho máy cấu hình yếu.",
      en: "Rebuilt Settings with a searchable 2-column layout, Background Studio (Dynamic/Static/Solid modes), and a one-click Low-End PC performance profile.",
    },
    highlights: [
      {
        vi: "Cài đặt 2 cột trực quan kèm ô tìm kiếm nhanh từng tùy chọn",
        en: "Clean 2-column Settings architecture with instant category/setting search",
      },
      {
        vi: "Background Studio (Động / Tĩnh / Đơn sắc) & hồ sơ Tối ưu máy yếu giảm blur/chuyển động/ảnh bìa",
        en: "Background Studio (Dynamic/Static/Solid) and Low-End PC profile toggling blur, motion, and artwork caps",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thiết kế lại trang DesktopSettingsPage theo dạng 2 cột dễ tìm, thêm thanh lọc cài đặt nhanh và tách phần Ủng hộ sang route riêng gọn gàng.",
          en: "Redesigned DesktopSettingsPage into a searchable 2-column layout and moved Support QR out to a dedicated route.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Thêm Background Studio (dynamic/static/solid) cùng cấu hình Hiệu năng cho máy yếu (giảm blur, giảm chuyển động, giới hạn độ phân giải ảnh bìa).",
          en: "Added Background Studio modes and a Low-End PC performance preset to cut blur, motion, and high-res artwork overhead.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.25`,
    assets: buildDefaultAssets("1.0.25"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.24",
    tag: "v1.0.24",
    publishedAt: "2026-12-06T10:16:34Z",
    title: {
      vi: "Trang Album riêng, Tìm kiếm Hàng chờ gọn sạch & Ghim nổi Desktop Widget",
      en: "Dedicated Album Page, Quiet Queue Search & Pinned Desktop Widget",
    },
    summary: {
      vi: "Ra mắt trang Album chuyên biệt hỗ trợ lưu trọn album vào Thư viện, làm lại thanh tìm kiếm trong Hàng chờ tinh gọn và mặc định ghim nổi (Always on Top) cho Desktop Widget.",
      en: "Launched a dedicated Album page with full album saving, refined inline Queue search rows, and enabled persistent always-on-top pinning for the Desktop Widget.",
    },
    highlights: [
      {
        vi: "Trang Album riêng (/album/:id) hỗ trợ phát cả album, thêm hàng chờ và lưu vào Thư viện",
        en: "Dedicated Album view (/album/:id) with full-album queue, library saving, and playlist creation",
      },
      {
        vi: "Tìm bài ngay trong bảng Hàng chờ với nút Phát tiếp / Thêm vào hàng chờ gọn gàng",
        en: "Quiet inline Queue search with Play Next, Add to Queue, and Escape clearing",
      },
      {
        vi: "Desktop Widget mặc định ghim luôn nổi (Always on Top) và lưu lại trạng thái ghim",
        en: "Desktop Widget defaults to pinned always-on-top with persistent pin toggle",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Xây dựng trang AlbumView riêng (/album/:id) và tab Album đã lưu trong Thư viện, liên kết trực tiếp từ thẻ phát hành của trang Nghệ sĩ.",
          en: "Created dedicated AlbumView (/album/:id) and Saved Albums library tab linked directly from Artist discography cards.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh giản giao diện tìm kiếm trong QueuePanelView & ExpandedPlayer (phát không phá hàng chờ, nhấn Esc xóa nhanh) và ghim nổi Desktop Widget ổn định.",
          en: "Streamlined Queue search interactions (non-destructive play, Escape to clear) and persisted Desktop Widget always-on-top pin state.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.24`,
    assets: buildDefaultAssets("1.0.24"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.23",
    tag: "v1.0.23",
    publishedAt: "2026-12-06T08:13:48Z",
    title: {
      vi: "Sửa proxy stream trực tiếp, Chia chunk 2MB & Tự phục hồi khi đứng mạng",
      en: "Direct Audio Proxy URL Fix, 2MB Chunking, Preflight & Stall Recovery",
    },
    summary: {
      vi: "Khắc phục chuẩn URL proxy stream trên Windows WebView2, chia nhỏ luồng tải theo từng chunk 2MB có kiểm tra preflight và tự động phục hồi mượt khi mạng chập chờn.",
      en: "Fixed platform-valid custom protocol proxy URLs on Windows, added 2MB HTTP range chunking with preflight checks, and built automatic stall recovery.",
    },
    highlights: [
      {
        vi: "Sửa định dạng URL mussy-stream chuẩn Windows giúp luồng âm thanh trực tiếp ổn định",
        en: "Platform-valid mussy-stream proxy URL format fixing Windows stream loading",
      },
      {
        vi: "Chia nhỏ chunk 2MB, chống treo mạng và tự động làm mới URL/fallback mượt khi đứng buffer",
        en: "2MB range chunking and automatic stall recovery with seamless URL refresh or fallback",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Chuẩn hóa URL proxy mussy-stream.localhost trên Windows và giới hạn open-range thành từng gói 2MB tránh nghẽn băng thông.",
          en: "Standardized mussy-stream.localhost URLs on Windows and capped open HTTP Range requests to 2MB chunks.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Bổ sung preflight kiểm tra khả dụng, chống báo buffering giả khi đã đệm >1.5s và tự phục hồi khi luồng phát bị treo.",
          en: "Added stream preflight validation, buffered-headroom stall filtering, and automatic recovery on stalled streams.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.23`,
    assets: buildDefaultAssets("1.0.23"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.22",
    tag: "v1.0.22",
    publishedAt: "2026-12-05T11:58:52Z",
    title: {
      vi: "Thống kê nghe nhạc kiểu Spotify, Lưu tổng hợp dài hạn & Xuất ảnh PNG",
      en: "Spotify-Style Listening Stats, Long-Term Rollups & PNG Export",
    },
    summary: {
      vi: "Nâng cấp Mussy Recap với bảng thống kê thời gian nghe, nghệ sĩ & bài hát nghe nhiều nhất theo chu kỳ dài hạn và xuất thẻ Recap PNG sắc nét để chia sẻ.",
      en: "Upgraded Mussy Recap with Spotify-style listening statistics, long-term rollup persistence, and crisp high-DPI PNG card export.",
    },
    highlights: [
      {
        vi: "Thống kê tổng phút nghe, Top bài hát & Top nghệ sĩ với lưu trữ tổng hợp dài hạn",
        en: "Total listening time, Top Tracks, and Top Artists powered by long-term rollup history",
      },
      {
        vi: "Xuất thẻ Mussy Recap dạng ảnh PNG chất lượng cao chỉ bằng 1 lần bấm",
        en: "One-click high-resolution PNG export for sharing Mussy Recap cards",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung kho thống kê nghe nhạc dài hạn (listening-stats store) theo ngày/tháng và tổng hợp số lần SponsorBlock đã bỏ qua.",
          en: "Added long-term listening statistics rollups and SponsorBlock time-saved tracking.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thiết kế lại trang Mussy Recap trực quan kiểu Spotify và hỗ trợ xuất ảnh PNG chia sẻ nhanh.",
          en: "Refined Mussy Recap visuals and added crisp PNG snapshot export.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.22`,
    assets: buildDefaultAssets("1.0.22"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.21",
    tag: "v1.0.21",
    publishedAt: "2026-12-05T03:56:58Z",
    title: {
      vi: "Sound Studio Pro: 10-Band EQ, 8D Audio, Reverb/Delay, AutoEQ & SponsorBlock",
      en: "Sound Studio Pro: Direct Audio Stream, 10-Band EQ, 8D DSP, AutoEQ & SponsorBlock",
    },
    summary: {
      vi: "Ra mắt hệ thống phát âm thanh trực tiếp kèm Sound Studio đầy đủ: 10-band EQ, 8D Audio, Reverb, Delay, tra cứu cấu hình tai nghe AutoEQ và tự động bỏ qua đoạn quảng cáo/intro SponsorBlock.",
      en: "Launched direct audio streaming paired with Sound Studio: 10-band EQ, 8D Audio, Reverb, Delay, AutoEQ headphone profiles, and automatic SponsorBlock segment skipping.",
    },
    highlights: [
      {
        vi: "Sound Studio tích hợp 10-Band EQ, 8D Audio, Spatial Width, Reverb, Delay & Loudness",
        en: "Built-in Sound Studio with 10-Band EQ, 8D Audio, Spatial Width, Reverb, Delay & Loudness",
      },
      {
        vi: "Tìm kiếm & áp dụng hàng nghìn profile tai nghe từ cơ sở dữ liệu AutoEQ",
        en: "Search and apply thousands of calibrated headphone profiles via AutoEQ",
      },
      {
        vi: "SponsorBlock tự động nhảy qua đoạn intro, outro, quảng cáo hoặc im lặng trong MV",
        en: "Automatic SponsorBlock skipping for music video intros, outros, and non-music segments",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Xây dựng luồng âm thanh trực tiếp (direct audio proxy + WebPO resolver) cho phép xử lý DSP chất lượng cao cho mọi bài nhạc YouTube Music.",
          en: "Built direct audio stream proxy and WebPO resolver enabling studio-grade DSP on YouTube Music tracks.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Thêm Sound Studio (10-band EQ, Preamp, 8D Audio, 4 preset Reverb, Stereo Delay, AutoEQ) và tự động bỏ qua đoạn không phải nhạc với SponsorBlock.",
          en: "Added Sound Studio DSP controls, AutoEQ profile search/import, and automatic SponsorBlock skipping.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.21`,
    assets: buildDefaultAssets("1.0.21"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.20",
    tag: "v1.0.20",
    publishedAt: "2026-12-04T17:00:02Z",
    title: {
      vi: "Thẻ thông tin Nghệ sĩ ở bảng Đang phát & Sửa lỗi Lặp/Phát lại",
      en: "Now Playing Artist Bio Card & Repeat/Replay Fixes",
    },
    summary: {
      vi: "Hiển thị ảnh đại diện, tiểu sử nghệ sĩ và thông tin bài hát ngay ở bảng Đang phát bên phải, đồng thời khắc phục các lỗi ở chế độ Lặp 1 bài và phát lại từ đầu.",
      en: "Added Artist avatar, bio, and track credits to the Right Now Playing panel and resolved edge cases in Repeat One and Replay actions.",
    },
    highlights: [
      {
        vi: "Thẻ Nghệ sĩ có ảnh đại diện & tiểu sử ngay trong bảng Đang phát bên phải",
        en: "Rich Artist avatar, bio, and track details inside the Now Playing side panel",
      },
      {
        vi: "Sửa dứt điểm lỗi lặp 1 bài (Repeat One) và bấm phát lại bài hiện tại",
        en: "Fixed Repeat One looping and same-track replay edge cases",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Bổ sung thẻ thông tin Nghệ sĩ (ảnh đại diện, tiểu sử, lượng người nghe) và chi tiết bài hát ở bảng Đang phát.",
          en: "Added Artist avatar, bio, and track info cards to the RightPanel Now Playing view.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Khắc phục lỗi chế độ Lặp 1 bài và tua lại đầu bài không phát tiếp trên cả deck HTML5 lẫn YouTube.",
          en: "Fixed Repeat One and replay-from-start behavior across HTML5 and YouTube playback decks.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.20`,
    assets: buildDefaultAssets("1.0.20"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.19",
    tag: "v1.0.19",
    publishedAt: "2026-12-04T13:34:37Z",
    title: {
      vi: "Sửa giật video bìa Nghệ sĩ & Tối ưu độ phân giải ảnh thumbnail",
      en: "Artist Cover Video Lag Fix & Smart Thumbnail Resolution",
    },
    summary: {
      vi: "Loại bỏ hiện tượng khựng/giật khi phát video nền trang Nghệ sĩ và tối ưu kích thước ảnh thumbnail tải xuống giúp cuộn danh sách nhanh và tiết kiệm băng thông hơn.",
      en: "Eliminated stuttering on Artist hero cover videos and tuned thumbnail artwork resolutions for faster list scrolling and lower memory usage.",
    },
    highlights: [
      {
        vi: "Video bìa trang Nghệ sĩ phát mượt, không còn giật khung hình",
        en: "Smooth, stutter-free Artist hero cover video playback",
      },
      {
        vi: "Chọn kích thước ảnh bìa tối ưu theo từng vị trí hiển thị giúp giảm tải RAM",
        en: "Context-aware thumbnail resolution scaling to reduce bandwidth and RAM footprint",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Khắc phục tình trạng lag/khựng ở video bìa HD trang Nghệ sĩ khi tải cùng lúc với giao diện.",
          en: "Fixed frame drops and buffering lag on Artist hero cover video backdrops.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Tối ưu độ phân giải ảnh thumbnail theo kích thước thẻ hiển thị để giảm RAM và tăng tốc độ cuộn.",
          en: "Optimized thumbnail artwork URL sizing per component to cut decode cost and speed up scrolling.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.19`,
    assets: buildDefaultAssets("1.0.19"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.18",
    tag: "v1.0.18",
    publishedAt: "2026-12-04T12:55:10Z",
    title: {
      vi: "Video bìa Nghệ sĩ HD native phát nền không làm gián đoạn nhạc",
      en: "Native HD Artist Cover Video Stream Without Pausing Audio",
    },
    summary: {
      vi: "Phát video bìa HD trực tiếp trên phần Hero trang Nghệ sĩ bằng luồng video không tiếng riêng biệt, giữ nhạc đang nghe chạy liên tục hoàn toàn không bị ngắt.",
      en: "Streamed native muted HD cover videos on Artist hero headers without interrupting or pausing the active music playback.",
    },
    highlights: [
      {
        vi: "Video nền Hero trang Nghệ sĩ sắc nét chuẩn HD, không bao giờ làm dừng nhạc đang phát",
        en: "Crisp native HD Artist hero video streams that never pause or interrupt music playback",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Tách luồng video bìa HD câm tiếng riêng trong Rust giúp xem hình ảnh nghệ sĩ sống động ngay cả khi đang nghe một bài hát khác.",
          en: "Added native muted HD cover video stream resolution in Rust so Artist headers animate cleanly alongside active audio playback.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Chuyển mượt từ ảnh tĩnh sang video nền HD với hiệu ứng hiện dần êm mắt.",
          en: "Polished seamless fade-in transition from static cover artwork to live HD hero video.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.18`,
    assets: buildDefaultAssets("1.0.18"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.17",
    tag: "v1.0.17",
    publishedAt: "2026-12-04T11:59:55Z",
    title: {
      vi: "Mở rộng cột Lời bài hát & Dấu ấn thương hiệu Mussy ở Trình phát toàn màn hình",
      en: "Wider Lyrics Column & Expanded Player Bottom Mussy Signature",
    },
    summary: {
      vi: "Tăng độ rộng cột lời bài hát cho dễ đọc hơn trên màn hình lớn và hoàn thiện chữ ký thương hiệu Mussy tinh tế ở đáy Trình phát mở rộng.",
      en: "Widened the synchronized lyrics reading column in Expanded Player and added a subtle bottom Mussy brand signature.",
    },
    highlights: [
      {
        vi: "Cột lời bài hát rộng rãi, thoáng mắt hơn trong chế độ toàn màn hình",
        en: "Wider, more comfortable lyrics reading column in Expanded Player",
      },
      {
        vi: "Hoàn thiện chi tiết nhận diện Mussy tinh giản ở cạnh dưới trình phát",
        en: "Subtle Mussy brand signature grounding the Expanded Player layout",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Mở rộng bề ngang cột Lời bài hát giúp câu lời dài hiển thị tự nhiên, ít xuống dòng thừa.",
          en: "Expanded the lyrics column width in ExpandedPlayer to minimize awkward line wrapping.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thêm chi tiết chữ ký thương hiệu Mussy tinh tế ở đáy màn hình Trình phát mở rộng.",
          en: "Added a refined bottom Mussy brand signature to ExpandedPlayer.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.17`,
    assets: buildDefaultAssets("1.0.17"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.16",
    tag: "v1.0.16",
    publishedAt: "2026-12-04T11:12:13Z",
    title: {
      vi: "Skin Poster & Cassette cho Widget, Mussy Recap Studio & Menu âm thanh gọn",
      en: "Widget Poster & Cassette Skins, Mussy Recap Studio & Compact Audio Menu",
    },
    summary: {
      vi: "Mở rộng bộ giao diện Desktop Widget với skin Poster và băng Cassette cổ điển, ra mắt Mussy Recap Studio kèm bộ sticker và làm gọn menu điều khiển âm thanh.",
      en: "Added Poster and retro Cassette skins to the Desktop Widget, launched Mussy Recap Studio with customizable stickers, and streamlined the audio popover menu.",
    },
    highlights: [
      {
        vi: "Thêm giao diện Poster & băng Cassette xoay cổ điển cho Desktop Widget nổi",
        en: "New Poster and animated retro Cassette skins for the floating Desktop Widget",
      },
      {
        vi: "Ra mắt Mussy Recap Studio với bộ sticker trang trí thẻ tổng kết âm nhạc",
        en: "Mussy Recap Studio with customizable sticker pack for music recap cards",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung skin Poster và Cassette cho cửa sổ Desktop Widget cùng trang Mussy Recap Studio có bộ nhãn dán tùy chỉnh.",
          en: "Added Poster and Cassette Widget skins alongside the Mussy Recap Studio and sticker pack.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thu gọn menu cài đặt âm thanh trên thanh phát cho thao tác một chạm nhanh hơn.",
          en: "Refined the player dock audio menu into a cleaner, compact popover.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.16`,
    assets: buildDefaultAssets("1.0.16"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.15",
    tag: "v1.0.15",
    publishedAt: "2026-12-04T10:20:08Z",
    title: {
      vi: "Bộ chọn lời bài hát có chuyển động, Chuyển nhanh 1/2/3/4 & Thanh công cụ thu gọn",
      en: "Animated Lyrics Picker, Quick 1/2/3/4 Selector & Collapsible Toolbar",
    },
    summary: {
      vi: "Nâng cấp trải nghiệm chọn nguồn lời bài hát với hiệu ứng mượt, phím chọn nhanh phiên bản 1/2/3/4 và thanh công cụ lời có thể thu gọn giúp không gian sạch mắt.",
      en: "Polished the multi-source lyrics picker with smooth animations, quick 1/2/3/4 candidate switching, and a collapsible lyrics toolbar.",
    },
    highlights: [
      {
        vi: "Chọn nhanh phiên bản lời bài hát 1/2/3/4 ngay khi lời chưa khớp bản thu",
        en: "Instant 1/2/3/4 candidate switcher when comparing multiple synced lyric versions",
      },
      {
        vi: "Thanh công cụ lời bài hát có thể thu gọn giúp tập trung trọn vẹn vào lời nhạc",
        en: "Collapsible lyrics toolbar keeping the reading area distraction-free",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thêm hiệu ứng mở/đóng mượt cho bộ chọn nguồn lời bài hát, nút chọn nhanh 1/2/3/4 và chế độ thu gọn thanh công cụ lời.",
          en: "Added animated lyrics candidate picker, quick 1/2/3/4 buttons, and a collapsible toolbar in LyricsPanelView.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Cải thiện độ ổn định khi đổi giữa các bản lời khác nhau mà không làm nhảy vị trí cuộn.",
          en: "Smoothed transitions when switching lyric versions without losing scroll alignment.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.15`,
    assets: buildDefaultAssets("1.0.15"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.14",
    tag: "v1.0.14",
    publishedAt: "2026-12-04T09:45:30Z",
    title: {
      vi: "Xếp hạng đồng bộ lời thông minh, So khớp thời lượng thực & Bộ chọn phiên bản lời",
      en: "Smart Lyric Sync Ranking, Live Duration Matching & Version Picker",
    },
    summary: {
      vi: "Tự động chấm điểm và chọn bản lời khớp nhất theo thời lượng thực của bài hát đang phát, đồng thời cho phép người dùng tự đổi sang bản lời thay thế chỉ bằng 1 chạm.",
      en: "Scored and ranked multi-source lyrics against live track duration and added an interactive version picker to switch between candidate lyrics.",
    },
    highlights: [
      {
        vi: "Tự so khớp thời lượng thực của bài hát để chọn đúng bản lời (Studio vs Live/Remix)",
        en: "Live duration matching automatically selects the closest synced lyric version",
      },
      {
        vi: "Cho phép chuyển đổi qua lại giữa nhiều nguồn lời khác nhau ngay trong màn hình Lời",
        en: "Built-in version picker to switch between alternative lyric sources on the fly",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung thuật toán chấm điểm thông minh cho lời bài hát đa nguồn dựa trên thời lượng thực và độ khớp tiêu đề/nghệ sĩ.",
          en: "Implemented smart multi-source lyric ranking weighted by live playback duration and title/artist similarity.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Thêm trình chọn phiên bản lời (Lyrics Version Picker) hiển thị rõ nguồn và loại lời đồng bộ.",
          en: "Added a Lyrics Version Picker showing source badges and sync quality.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.14`,
    assets: buildDefaultAssets("1.0.14"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.13",
    tag: "v1.0.13",
    publishedAt: "2026-12-04T08:59:36Z",
    title: {
      vi: "Windows SMTC, Discord RPC, Smart Radio, Nhạc nội bộ + EQ, Ctrl+K & Lời 4 tầng",
      en: "Windows SMTC, Discord Rich Presence, Smart Radio, Local Music + EQ, Ctrl+K & 4-Tier Lyrics",
    },
    summary: {
      vi: "Bản nâng cấp lớn mang đến điều khiển Media Windows (SMTC), Discord Rich Presence, Smart Radio tự gợi ý bài tiếp, thư viện nhạc ngoại tuyến (Local Music), bảng lệnh nhanh Ctrl+K và hệ thống tìm lời 4 tầng.",
      en: "Major milestone introducing native Windows SMTC controls, Discord Rich Presence, Smart Radio auto-queue, Local Music library with EQ, Ctrl+K command palette, and 4-tier lyrics lookup.",
    },
    highlights: [
      {
        vi: "Tích hợp Windows Media Controls (SMTC) & hiển thị bài đang nghe trên Discord Rich Presence",
        en: "Native Windows SMTC media overlay controls and live Discord Rich Presence",
      },
      {
        vi: "Phát nhạc nội bộ từ máy tính (MP3/FLAC/WAV/OGG/M4A), Smart Radio & tìm nhanh Ctrl+K",
        en: "Local Music folder scanner & playback, Smart Auto-Radio, and Ctrl+K command palette",
      },
      {
        vi: "Hệ thống tìm lời bài hát 4 tầng (LRCLIB, NetEase, QQ/KuGou, YouTube Music)",
        en: "4-tier lyrics engine combining LRCLIB, NetEase, QQ/KuGou, and YouTube Music sources",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Tích hợp Windows SMTC (hiển thị ảnh bìa & điều khiển trên màn hình khóa/phím cứng) và Discord Rich Presence trực tiếp bằng Rust.",
          en: "Integrated Windows SMTC media session controls and native Rust Discord Rich Presence.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Bổ sung quét & phát nhạc lưu trên máy (Local Music + EQ), chế độ Smart Radio tự động nối bài hợp gu, bảng tìm kiếm nhanh Ctrl+K và tra lời 4 tầng.",
          en: "Added Local Music library playback, Smart Radio auto-queue, Ctrl+K quick command palette, and 4-tier multi-source lyrics lookup.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Bổ sung giao thức mussy-local trong lõi Rust để đọc tệp nhạc nội bộ an toàn và hỗ trợ tua mượt.",
          en: "Added the mussy-local custom URI protocol in Rust for safe, seekable local audio streaming.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.13`,
    assets: buildDefaultAssets("1.0.13"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.12",
    tag: "v1.0.12",
    publishedAt: "2026-12-04T04:44:13Z",
    title: {
      vi: "Chuyển động nền Aurora lỏng sống động (Vivid Liquid Aurora)",
      en: "Vivid Liquid Aurora Background Motion",
    },
    summary: {
      vi: "Nâng cấp hiệu ứng nền màu động thành lớp ánh sáng cực quang chuyển động lỏng sống động hơn trên toàn ứng dụng, bảng Đang phát và trình phát toàn màn hình.",
      en: "Upgraded the dynamic ambient backdrop into vivid liquid aurora motion across the main canvas, right Now Playing panel, and fullscreen Expanded Player.",
    },
    highlights: [
      {
        vi: "Chuyển động nền Liquid Aurora sâu màu và mượt mắt hơn theo ảnh bìa",
        en: "Richer, smoother Liquid Aurora background motion synced to album artwork",
      },
      {
        vi: "Đồng bộ hiệu ứng chuyển cảnh ảnh bìa CrossfadeCover với nền cực quang",
        en: "Synchronized CrossfadeCover transitions with the upgraded aurora layers",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Nâng cấp hiệu ứng nền AmbientTrackBackdrop sang chuyển động Liquid Aurora sống động, tăng độ chiều sâu màu theo ảnh bìa bài hát.",
          en: "Enhanced AmbientTrackBackdrop with vivid liquid aurora motion and richer artwork-driven color depth.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh chỉnh chuyển cảnh CrossfadeCover, bảng phải (RightPanel) và Trình phát mở rộng (ExpandedPlayer) đồng bộ hoàn hảo với nền cực quang mới.",
          en: "Polished CrossfadeCover, RightPanel, and ExpandedPlayer layers to blend seamlessly with the vivid aurora backdrop.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.12`,
    assets: buildDefaultAssets("1.0.12"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.11",
    tag: "v1.0.11",
    publishedAt: "2026-12-03T19:58:09Z",
    title: {
      vi: "Giao diện Cinema Video mới, Sửa lỗi khựng phát nhạc & Glass Skeleton tối giản",
      en: "Cinema Video UI, Playback Stall Fixes & Minimalist Glass Skeletons",
    },
    summary: {
      vi: "Hoàn thiện trình phát video điện ảnh trong Expanded Player, khắc phục triệt để tình trạng khựng hoặc kẹt phát nhạc khi chuyển bài và tinh giản hiệu ứng tải kính mờ.",
      en: "Refined the Cinema Video player UI inside Expanded Player, fixed playback stall edge cases in YouTubeEmbedDeck and desktop sync, and streamlined minimalist glass skeletons.",
    },
    highlights: [
      {
        vi: "Giao diện xem video điện ảnh (Cinema Video UI) mượt mà ngay trong trình phát",
        en: "Refined Cinema Video playback experience directly inside Expanded Player",
      },
      {
        vi: "Khắc phục tình trạng đứng/khựng khi chuyển bài hoặc đồng bộ cửa sổ desktop",
        en: "Fixed playback stall issues across YouTubeEmbedDeck and DesktopSyncBridge",
      },
      {
        vi: "Tinh giản hiệu ứng loading Glass Skeleton thanh thoát hơn",
        en: "Streamlined minimalist frosted-glass loading skeletons",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Nâng cấp giao diện Cinema Video trên YouTubeEmbedDeck và ExpandedPlayer giúp chuyển đổi giữa chế độ nghe nhạc và xem MV liền mạch.",
          en: "Upgraded Cinema Video UI across YouTubeEmbedDeck and ExpandedPlayer for seamless switching between audio and music video modes.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Khắc phục lỗi khựng/đứng phát nhạc trên YouTubeEmbedDeck và tăng độ ổn định cho cầu đồng bộ DesktopSyncBridge.",
          en: "Fixed playback stall conditions in YouTubeEmbedDeck and hardened DesktopSyncBridge synchronization.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh giản bộ khung tải Glass Skeleton tối giản, gọn mắt hơn trên toàn giao diện.",
          en: "Refined loading skeletons into a cleaner, minimalist frosted-glass style.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Bổ sung xử lý nền trong lõi Rust (src-tauri) và mở rộng bộ test tự động cho trình phát video.",
          en: "Added native Rust backend improvements and expanded automated tests for YouTubeEmbedDeck.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.11`,
    assets: buildDefaultAssets("1.0.11"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.10",
    tag: "v1.0.10",
    publishedAt: "2026-12-03T12:19:17Z",
    title: {
      vi: "Glass Shimmer Skeleton, Hiệu ứng Cross-Blur Reveal & Sửa tách nghệ sĩ kết hợp",
      en: "Frosted Glass Shimmer Skeletons, Cross-Blur Reveal & Vietnamese Collab Fix",
    },
    summary: {
      vi: "Bổ sung hiệu ứng khung tải kính mờ lấp lánh, chuyển cảnh mờ chéo ở trang Nghệ sĩ và sửa lỗi tách tên các nghệ sĩ Việt Nam hát kết hợp (collab).",
      en: "Introduced frosted-glass shimmer skeletons, cross-blur reveal choreography on Artist heroes, and fixed parsing for Vietnamese collaborating artist credits.",
    },
    highlights: [
      {
        vi: "Khung tải Frosted Glass Shimmer & chuyển cảnh Cross-Blur mượt mà",
        en: "Frosted glass shimmer skeletons with smooth cross-blur reveal choreography",
      },
      {
        vi: "Sửa tách tên nghệ sĩ Việt Nam kết hợp (ft., x, cùng với) chính xác hơn",
        en: "Fixed Vietnamese multi-artist collaboration parsing in track credits & YouTube Music",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Thiết kế hệ thống Frosted Glass Shimmer Skeleton với hiệu ứng hiện dần Cross-Blur và biên đạo phần Hero trang Nghệ sĩ.",
          en: "Added frosted-glass shimmer skeletons, cross-blur reveal transitions, and refined Artist hero choreography.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi phân tích và tách tên nghệ sĩ Việt Nam kết hợp (collab) ở cả Rust ytmusic và artist-credits, giúp bấm vào từng nghệ sĩ chính xác.",
          en: "Fixed Vietnamese artist collaboration parsing across both Rust ytmusic backend and artist-credits utilities.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.10`,
    assets: buildDefaultAssets("1.0.10"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.9",
    tag: "v1.0.9",
    publishedAt: "2026-12-03T11:53:35Z",
    title: {
      vi: "Menu chuột phải chuẩn Native, Nâng cấp ảnh bìa HD & Giảm tiêu thụ VRAM",
      en: "Native Track Context Menu, HD Artwork Upscaling & Low-VRAM Ambient",
    },
    summary: {
      vi: "Thêm menu chuột phải đầy đủ cho mọi bài hát, hỗ trợ bấm nguyên hàng để phát, tự nâng độ phân giải ảnh bìa sắc nét (HD) và tối ưu VRAM cho nền ambient.",
      en: "Added a rich native right-click context menu for tracks, full-row click playback, animated circle checkmarks, automatic HD artwork upscaling, and low-VRAM ambient textures.",
    },
    highlights: [
      {
        vi: "Menu chuột phải (TrackContextMenu) & bấm cả hàng bài hát để phát nhanh",
        en: "Native right-click track context menu and full-row click interaction",
      },
      {
        vi: "Tự động nâng cấp độ phân giải ảnh bìa HD (artwork upscaling)",
        en: "Automatic HD artwork URL upscaling across Home, Search, Artist, and Widget",
      },
      {
        vi: "Nút đánh dấu CircleCheck chuyển động mượt & tối ưu VRAM nền ambient",
        en: "Animated CircleCheck feedback and lower-VRAM ambient texture pipeline",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Bổ sung menu chuột phải (TrackContextMenu) đầy đủ thao tác (phát tiếp, thêm hàng chờ, đi tới nghệ sĩ, thích, chia sẻ) và hỗ trợ bấm toàn bộ hàng bài hát.",
          en: "Added a comprehensive native right-click TrackContextMenu and full-row click interaction on track lists.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Thêm mô-đun nâng cấp ảnh bìa HD tự động (artwork.ts) giúp ảnh album/nghệ sĩ sắc nét trên toàn app và Desktop Widget.",
          en: "Implemented HD artwork upscaling (artwork.ts) for crisp album and artist covers across the app and Widget.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Thêm hiệu ứng nút xác nhận CircleCheck mượt mà cho các thao tác lưu, thích và thêm vào playlist.",
          en: "Added animated CircleCheck confirmation indicators for likes, saves, and playlist actions.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Tối ưu texture nền màu động giúp giảm lượng VRAM tiêu thụ đáng kể khi nghe nhạc dài giờ.",
          en: "Optimized ambient backdrop textures to significantly reduce GPU VRAM footprint during long sessions.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.9`,
    assets: buildDefaultAssets("1.0.9"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.8",
    tag: "v1.0.8",
    publishedAt: "2026-12-03T10:30:22Z",
    title: {
      vi: "Nền cực quang trôi nhẹ GPU-light trên toàn ứng dụng",
      en: "GPU-Light Fluid Aurora Background Drift",
    },
    summary: {
      vi: "Ra mắt hiệu ứng nền cực quang chuyển động chậm mượt mà, tối ưu nhẹ GPU cho toàn bộ ứng dụng, bảng phải Đang phát và Trình phát mở rộng.",
      en: "Introduced GPU-light fluid aurora background drift smoothly animating across the main app, Right Panel, and Expanded Player.",
    },
    highlights: [
      {
        vi: "Hiệu ứng cực quang (Fluid Aurora Drift) tối ưu nhẹ GPU",
        en: "GPU-light fluid aurora background drift synced to the active track",
      },
      {
        vi: "Tùy chọn bật/tắt hiệu ứng nền chuyển động ngay trong Cài đặt",
        en: "Dedicated setting toggle to control ambient background motion",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm hiệu ứng nền cực quang chuyển động chậm (Fluid Aurora Drift) tối ưu nhẹ GPU trên giao diện chính, bảng phải và Expanded Player.",
          en: "Added GPU-light fluid aurora background drift across the main viewport, right panel, and expanded player.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp chuyển mượt màu bìa CrossfadeCover và bổ sung tùy chọn điều chỉnh hiệu ứng nền trong Cài đặt.",
          en: "Enhanced CrossfadeCover color blending and added ambient motion preferences in Desktop Settings.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.8`,
    assets: buildDefaultAssets("1.0.8"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.7",
    tag: "v1.0.7",
    publishedAt: "2026-12-02T16:54:56Z",
    title: {
      vi: "Màn hình khởi động Deck-Shuffle, Cân bằng Widget với nút Trộn bài & Tinh gọn ứng dụng",
      en: "Deck-Shuffle Launch Splash, Balanced Widget with Shuffle & Streamlined Lyrics",
    },
    summary: {
      vi: "Thêm màn hình khởi động Deck-Shuffle sang trọng khi mở Mussy, bổ sung nút Trộn bài (Shuffle) cân đối trên Desktop Widget và loại bỏ cửa sổ Mini Lyrics rời để giảm tài nguyên.",
      en: "Added an animated deck-shuffle launch splash screen, balanced floating Desktop Widget controls with a Shuffle button, and removed the standalone mini-lyrics window for a lighter footprint.",
    },
    highlights: [
      {
        vi: "Màn hình khởi động Deck-Shuffle mượt mà khi mở ứng dụng",
        en: "Animated deck-shuffle launch splash screen on startup",
      },
      {
        vi: "Desktop Widget cân đối hơn với nút Trộn bài (Shuffle) và Lặp lại",
        en: "Balanced Desktop Widget control bar with dedicated Shuffle button",
      },
      {
        vi: "Gỡ bỏ cửa sổ Mini Lyrics độc lập giúp ứng dụng gọn nhẹ hơn",
        en: "Removed standalone mini-lyrics window to keep desktop resources lean",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm màn hình khởi động AppLaunchSplash theo phong cách xáo đĩa (deck-shuffle) mượt mà khi mở Mussy.",
          en: "Added a tactile deck-shuffle AppLaunchSplash startup animation.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Cân đối lại hàng nút điều khiển trên Desktop Widget với nút Trộn bài (Shuffle) đối xứng cùng nút Lặp lại.",
          en: "Balanced Desktop Widget playback controls by pairing a Shuffle toggle alongside Repeat.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Loại bỏ cửa sổ Mini Lyrics rời (giữ lại trải nghiệm Lời đồng bộ mượt ngay trong bảng phải, Trình phát mở rộng và Widget) để giảm số cửa sổ WebView2.",
          en: "Removed the standalone mini-lyrics window (keeping synced lyrics integrated in the Right Panel, Expanded Player, and Widget) to reduce WebView2 overhead.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.7`,
    assets: buildDefaultAssets("1.0.7"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.6",
    tag: "v1.0.6",
    publishedAt: "2026-12-02T15:49:05Z",
    title: {
      vi: "MV nền nghệ sĩ hiện mượt 4.8s, Danh sách Album/Single thật & Sửa Vinyl Widget",
      en: "4.8s Hero MV Fade-In, Real Album/Single Tracklists & Height-Safe Vinyl Widget",
    },
    summary: {
      vi: "Tinh chỉnh MV nền trang Nghệ sĩ hiện dần mượt sau 4.8s, tải đúng danh sách bài thật trong từng Album/Single, thêm chuyển động trình phát video và chống tràn chiều cao trên Vinyl Widget.",
      en: "Polished Artist hero MV with a smooth 4.8s fade-in, fetched real tracklists for Albums and Singles, animated the video player, and fixed height overflow on the Vinyl widget.",
    },
    highlights: [
      {
        vi: "Hiệu ứng hiện dần MV nền 4.8s điện ảnh trên trang Nghệ sĩ",
        en: "Smooth 4.8s hero MV fade-in on Artist pages",
      },
      {
        vi: "Tải danh sách bài hát thật cho từng Album & Single từ YouTube Music",
        en: "Real Album & Single tracklist resolution directly from YouTube Music",
      },
      {
        vi: "Sửa kích thước Vinyl Widget an toàn không bị cắt khi thu nhỏ chiều cao",
        en: "Height-safe layout clamping on the Vinyl Desktop Widget",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Hỗ trợ tải danh sách bài hát thật bên trong các Album và Single trên trang Nghệ sĩ trực tiếp từ YouTube Music.",
          en: "Added real Album and Single tracklist loading inside Artist pages via YouTube Music backend.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh chỉnh MV nền đầu trang Nghệ sĩ hiện dần mượt trong 4.8s và bổ sung hiệu ứng chuyển động cho trình phát video.",
          en: "Added a smooth 4.8s fade-in for Artist hero MVs and animated transitions for the embedded video player.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Khắc phục lỗi tràn/cắt giao diện khi thay đổi chiều cao ở chế độ Đĩa xoay (Vinyl Widget).",
          en: "Fixed height-overflow clipping in Vinyl Widget mode so controls remain fully visible.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.6`,
    assets: buildDefaultAssets("1.0.6"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.5",
    tag: "v1.0.5",
    publishedAt: "2026-12-02T15:34:41Z",
    title: {
      vi: "Khớp chính xác Channel ID nghệ sĩ YouTube Music — Chấm dứt nhầm nghệ sĩ",
      en: "Exact YouTube Music Artist Channel ID Matching",
    },
    summary: {
      vi: "Cải thiện thuật toán định danh nghệ sĩ theo đúng Channel ID trên YouTube Music, khắc phục triệt để tình trạng lẫn bài hát của nghệ sĩ trùng tên.",
      en: "Rebuilt artist lookup to match exact YouTube Music channel IDs, eliminating mixed tracks from unrelated artists with similar names.",
    },
    highlights: [
      {
        vi: "Khớp chính xác Channel ID của từng nghệ sĩ trên YouTube Music",
        en: "Exact YouTube Music artist channel ID resolution in Rust backend",
      },
      {
        vi: "Ngăn hoàn toàn lỗi trộn lẫn bài hát giữa các nghệ sĩ trùng tên",
        en: "Stopped unrelated artists' tracks from mixing into artist profiles",
      },
    ],
    changes: [
      {
        category: "fix",
        text: {
          vi: "Khớp chính xác YouTube Music Artist Channel ID trong lõi Rust (ytmusic.rs), chấm dứt tình trạng hiển thị nhầm bài hát của nghệ sĩ khác trùng tên.",
          en: "Matched exact YouTube Music artist channel IDs in ytmusic.rs to stop mixing tracks from unrelated artists.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Cập nhật lớp api-interceptor truyền chính xác định danh kênh nghệ sĩ khi điều hướng.",
          en: "Updated desktop api-interceptor to preserve canonical artist channel IDs during navigation.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.5`,
    assets: buildDefaultAssets("1.0.5"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.4",
    tag: "v1.0.4",
    publishedAt: "2026-12-02T13:05:00Z",
    title: {
      vi: "Official MV Hero Video Backdrop cho Trang Nghệ sĩ & Tự động dự phòng",
      en: "Real Official MV Hero Video Backdrop on Artist Pages with Auto-Fallback",
    },
    summary: {
      vi: "Tự động chọn Official MV chuẩn của nghệ sĩ làm nền video điện ảnh ở trang Nghệ sĩ kèm cơ chế dự phòng mượt mà khi không có video khả dụng, đồng thời tinh gọn thẻ Ủng hộ.",
      en: "Automatically picks official music videos for Artist hero cinema backdrops with graceful auto-fallback and removes duplicate actions inside the Support card.",
    },
    highlights: [
      {
        vi: "Ưu tiên chọn Official MV thật làm video nền điện ảnh trang Nghệ sĩ",
        en: "Picks real Official MVs for cinematic Artist hero video backdrops",
      },
      {
        vi: "Cơ chế tự động chuyển dự phòng mượt khi video không khả dụng",
        en: "Graceful automatic fallback when a video backdrop is unavailable",
      },
      {
        vi: "Tinh gọn nút lặp lại trong thẻ Ủng hộ tác giả",
        en: "Cleaned up duplicate Open Source button inside the Support card",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Tự động chọn Official MV thật của nghệ sĩ làm nền video cho phần Cinema Hero trên trang Nghệ sĩ.",
          en: "Automatically selects real Official MVs for the Artist page cinema hero backdrop.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Bổ sung cơ chế tự động dự phòng mượt mà khi nguồn video không phát được.",
          en: "Added automatic fallback handling when an artist hero video cannot play.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Loại bỏ nút Mã nguồn mở bị lặp bên trong thẻ Ủng hộ tác giả giúp bố cục gọn gàng hơn.",
          en: "Removed the duplicate Open Source button inside the Support card.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.4`,
    assets: buildDefaultAssets("1.0.4"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.3",
    tag: "v1.0.3",
    publishedAt: "2026-12-02T12:28:39Z",
    title: {
      vi: "Trang chủ gọn gàng chuẩn YouTube Music & Cinema Artist Hero",
      en: "Organized YouTube Music Shelves & Cinema Artist Hero",
    },
    summary: {
      vi: "Sắp xếp lại toàn bộ Trang chủ thành các hàng kệ cuộn ngang mạch lạc, khôi phục video nền điện ảnh ở trang Nghệ sĩ và sửa lỗi cuộn trang khi điều hướng.",
      en: "Reorganized the Home view into crisp horizontal YouTube Music shelves, restored the cinematic video hero backdrop on Artist pages, and fixed scroll-to-top navigation.",
    },
    highlights: [
      {
        vi: "Các hàng kệ (shelves) cuộn ngang gọn gàng, khoảng cách thẻ đồng đều",
        en: "Clean horizontal YouTube Music shelves with disciplined card spacing",
      },
      {
        vi: "Khôi phục video backdrop và thẻ Cinema Hero ở trang Nghệ sĩ",
        en: "Restored hero video backdrop and cinema hero card on Artist pages",
      },
      {
        vi: "Tự động cuộn lên đầu trang khi chuyển trang mượt mà",
        en: "Automatic scroll-to-top on route navigation",
      },
    ],
    changes: [
      {
        category: "ui",
        text: {
          vi: "Tổ chức lại bố cục Trang chủ với các hàng kệ cuộn ngang đồng bộ trực tiếp YouTube Music và căn khoảng cách thẻ sắc nét.",
          en: "Organized Home layout with horizontal YouTube Music shelves and crisp card spacing.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Khôi phục nền video động ở phần đầu trang Nghệ sĩ cùng thẻ Cinema Hero nổi bật.",
          en: "Restored hero video backdrop and cinema hero card on the Artist view.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Sửa lỗi giữ nguyên vị trí cuộn cũ khi chuyển sang trang Nghệ sĩ hoặc trang mới.",
          en: "Fixed scroll-to-top reset when navigating between views.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Tối ưu lớp xử lý API nội bộ cho dữ liệu Trang chủ và trang Nghệ sĩ ổn định hơn.",
          en: "Refined desktop API interceptor reliability for Home and Artist data.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.3`,
    assets: buildDefaultAssets("1.0.3"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.2",
    tag: "v1.0.2",
    publishedAt: "2026-12-02T12:07:21Z",
    title: {
      vi: "Banner cập nhật trong app & Công tắc Sáng/Tối, Ngôn ngữ mượt mà",
      en: "In-App Update Banner & Animated Theme / Language Switches",
    },
    summary: {
      vi: "Thêm banner thông báo bản mới ngay trong thanh tiêu đề, thiết kế lại thẻ Giới thiệu & Ủng hộ tối giản cùng công tắc chuyển giao diện và ngôn ngữ có hiệu ứng trượt.",
      en: "Introduced an inline in-app update banner, redesigned the minimal About & Support card, and added animated switches for Theme and Language.",
    },
    highlights: [
      {
        vi: "Banner tự cập nhật trực quan ngay trong ứng dụng",
        en: "Non-intrusive in-app update banner with one-click install",
      },
      {
        vi: "Hiệu ứng trượt mượt cho công tắc Sáng/Tối & Việt/Anh",
        en: "Animated switches for Dark/Light theme and VI/EN language",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thêm thanh Update Banner tự thông báo khi có bản phát hành mới ngay trong giao diện chính.",
          en: "Added in-app Update Banner alerting users when a new signed release is available.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Tinh gọn thẻ Giới thiệu & Ủng hộ tác giả (VietQR TPBank) theo phong cách tối giản cao cấp.",
          en: "Redesigned the About & Support card with minimal studio styling and stylized VietQR.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nâng cấp công tắc chuyển đổi chế độ Sáng/Tối và Ngôn ngữ Việt/Anh với chuyển động mượt.",
          en: "Upgraded Theme and Language selectors with smooth animated switches.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.2`,
    assets: buildDefaultAssets("1.0.2"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.1",
    tag: "v1.0.1",
    publishedAt: "2026-12-02T12:04:00Z",
    title: {
      vi: "Nâng cấp Desktop Widget, Co giãn mượt & Trình cài đặt NSIS",
      en: "Fluid Desktop Widget Scaling, Repeat Control & NSIS Installer Polish",
    },
    summary: {
      vi: "Hoàn thiện Desktop Widget với nút Lặp lại (Repeat), tỉ lệ co giãn linh hoạt, khóa phóng to tràn màn hình và gắn biểu tượng Mussy vào bộ cài đặt Windows.",
      en: "Polished the floating Desktop Widget with a Repeat toggle, fluid responsive scaling, clamped max size, aligned window resize layout, and branded NSIS installer graphics.",
    },
    highlights: [
      {
        vi: "Widget hỗ trợ nút Lặp lại (Repeat) & co giãn tỉ lệ mượt",
        en: "Widget repeat toggle and fluid responsive scaling",
      },
      {
        vi: "Bộ cài đặt NSIS có icon và ảnh header Mussy riêng",
        en: "Branded NSIS Windows installer icon and header art",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Thay thế nút Thích trên Desktop Widget bằng nút Lặp lại (Repeat) trực quan và bổ sung co giãn đáp ứng theo kích thước cửa sổ.",
          en: "Replaced the Widget like icon with a Repeat mode control and added fluid responsive scaling.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Vô hiệu hóa phóng to toàn màn hình và giới hạn kích thước tối đa của Widget để tránh snap vỡ bố cục.",
          en: "Disabled maximize and clamped max dimensions on the Widget window to prevent full-screen snap.",
        },
      },
      {
        category: "fix",
        text: {
          vi: "Giữ căn thẳng thanh điều hướng trái, bảng phải và các thẻ khi người dùng kéo đổi kích thước cửa sổ.",
          en: "Kept sidebar, right panel, and cards aligned cleanly during window resizing.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Bổ sung biểu tượng & ảnh tiêu đề Mussy vào trình cài đặt NSIS và tinh chỉnh thông điệp trình cập nhật.",
          en: "Added Mussy icon and header graphic to the NSIS installer and polished updater copy.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.1`,
    assets: buildDefaultAssets("1.0.1"),
    totalDownloads: 0,
    isLatest: false,
  },
  {
    version: "1.0.0",
    tag: "v1.0.0",
    publishedAt: "2026-12-02T11:18:17Z",
    title: {
      vi: "Phát hành chính thức Mussy cho Windows (Tauri v2)",
      en: "Initial Public Release — Mussy for Windows (Tauri v2)",
    },
    summary: {
      vi: "Phiên bản đầu tiên của ứng dụng nghe nhạc Windows siêu nhẹ xây dựng bằng Tauri v2 (Rust + WebView2) & React 19 với đầy đủ đồng bộ YouTube Music, 3 kiểu Widget và nền màu động.",
      en: "First public Windows desktop release powered by Tauri v2 (Rust + WebView2) and React 19 with two-way YouTube Music sync, 3 floating Widget modes, synced lyrics, and Auto-Updater.",
    },
    highlights: [
      {
        vi: "Đồng bộ 2 chiều YouTube Music + Nền màu động theo ảnh bìa",
        en: "Two-way YouTube Music sync + Dynamic Ambient Backdrop",
      },
      {
        vi: "3 chế độ Desktop Widget nổi + Phím tắt toàn cục",
        en: "3 floating Desktop Widget styles + Global Hotkeys",
      },
    ],
    changes: [
      {
        category: "feature",
        text: {
          vi: "Đồng bộ trực tiếp YouTube Music: Trang chủ đề xuất, Bài hát đã thích, Playlist, Lịch sử nghe, Trang nghệ sĩ và đồng bộ nút Thích 2 chiều.",
          en: "Direct YouTube Music sync: Home recommendations, Liked songs, Playlists, History, Artist pages, and two-way Like sync.",
        },
      },
      {
        category: "feature",
        text: {
          vi: "Desktop Widget nổi hỗ trợ 3 kiểu giao diện: Thẻ đầy đủ, Thanh gọn và Đĩa xoay Vinyl, ghim luôn nổi (Always on Top).",
          en: "Floating Desktop Widget with 3 distinct layouts: Full Card, Compact Bar, and Vinyl Disc with Always on Top pin.",
        },
      },
      {
        category: "ui",
        text: {
          vi: "Nền màu động (Dynamic Ambient Backdrop) tự chuyển tông theo ảnh bìa bài đang phát ở cả Dark Mode và Light Mode.",
          en: "Dynamic Ambient Backdrop smoothly adapting interface lighting to the active track cover in both Dark and Light modes.",
        },
      },
      {
        category: "system",
        text: {
          vi: "Lõi Tauri v2 + Rust biên dịch tối ưu (LTO, strip), thu gọn xuống System Tray, Phím tắt toàn cục, Khởi động cùng Windows và Tự động cập nhật có chữ ký số.",
          en: "Optimized Tauri v2 + Rust core (LTO, strip), System Tray minimization, Global Hotkeys, Windows Autostart, and signed Auto-Updater.",
        },
      },
    ],
    htmlUrl: `${GITHUB_RELEASES_URL}/tag/v1.0.0`,
    assets: buildDefaultAssets("1.0.0"),
    totalDownloads: 0,
    isLatest: false,
  },
];
