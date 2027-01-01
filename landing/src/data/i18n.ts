export type Language = "vi" | "en";

export const COPY = {
  vi: {
    nav: {
      overview: "Giới thiệu",
      experience: "Giao diện",
      download: "Tải về",
      updates: "Cập nhật",
      changelog: "Changelog",
      downloadNow: "Tải ngay",
      openMenu: "Mở menu",
      closeMenu: "Đóng menu",
      switchTheme: "Chuyển chế độ Sáng / Tối",
    },
    hero: {
      latestTagPrefix: "Bản mới nhất",
      seeChanges: "Xem thay đổi",
      headlineLead: "Nghe nhạc thuần khiết,",
      headlineAccent: "nhẹ tựa không gian.",
      description:
        "Mussy là ứng dụng nghe nhạc mã nguồn mở cho Windows (Tauri v2 & Rust) và Android (Jetpack Compose & Media3). Đồng bộ trực tiếp YouTube Music, 4 kiểu Desktop Widget tràn viền, Sound Studio DSP 32-bit, lời đồng bộ và nền màu động Aurora.",
      primaryCta: "Tải ngay cho Windows",
      androidCta: "Tải Android APK",
      secondaryCta: "Xem giao diện thật",
      metaFormat: "Windows .exe/.msi · Android .apk ký số",
      metaRequirements: "Windows 10/11 (64-bit) & Android 8.0+ · Miễn phí & Mã nguồn mở",
      highlights: [
        "Lõi Tauri v2 + Rust & Android Native",
        "Đồng bộ YouTube Music 2 chiều",
        "Sound Studio DSP & Nền động Aurora",
      ],
    },
    showcase: {
      headingLead: "Giao diện thật,",
      headingAccent: "trên cả máy tính & điện thoại.",
      subtitle:
        "Toàn bộ ảnh demo dưới đây được chụp trực tiếp từ Mussy Desktop v1.0.36 (Windows) và Mussy Android v1.0.2 trên máy thật — đồng nhất phong cách kính mờ và nền động theo ảnh bìa.",
      authenticNote: "Ảnh chụp trực tiếp từ Mussy Desktop v1.0.36 (1280×820)",
      authenticMobileNote: "Ảnh chụp trực tiếp từ Mussy Android v1.0.2 trên máy thật",
      platformDesktop: "Máy tính",
      platformMobile: "Điện thoại",
      mobilePeekBadge: "Android v1.0.2 · Xem demo điện thoại",
      zoomLabel: "Phóng to",
      clickToExpand: "Bấm để xem toàn màn hình",
      previewLight: "Xem bản Sáng",
      previewDark: "Xem bản Tối",
      prevScreen: "Màn hình trước",
      nextScreen: "Màn hình tiếp theo",
      closePreview: "Đóng xem phóng to",
      row1: {
        title: "Trình phát toàn màn hình & Lời bài hát đồng bộ",
        description:
          "Đắm chìm trong không gian nghe nhạc không xao nhãng: nền động cực quang (Liquid Aurora) chuyển động mượt bằng GPU theo ảnh bìa bài hát, lời bài hát đồng bộ nổi bật từng câu kèm chỉnh lệch ±0.5s và Crossfade mượt mà.",
        bullets: [
          "Nền động cực quang (Liquid Aurora) tự chuyển tông mượt trên GPU theo từng ảnh bìa",
          "Lời bài hát đồng bộ thời gian thực, hỗ trợ chỉnh lệch ±0.5s hoặc dán lời nhanh",
          "Chồng âm (Crossfade) liền mạch giữa các bài và Sound Studio DSP tích hợp",
        ],
      },
      row2: {
        title: "Khám phá âm nhạc, 4 kiểu Desktop Widget & Cài đặt 2 cột",
        description:
          "Duyệt kho thể loại, bảng xếp hạng cập nhật liên tục và tùy biến toàn bộ ứng dụng với 4 kiểu Desktop Widget ảnh bìa tràn viền, phím tắt toàn cục cùng đồng bộ tài khoản YouTube Music bảo mật.",
        tabExplore: "Khám phá & BXH",
        tabSettings: "Widget & Cài đặt",
        bullets: [
          "Kho thể loại & tâm trạng đa dạng kèm Bảng xếp hạng thịnh hành cập nhật liên tục",
          "4 kiểu Desktop Widget tràn viền (Tràn viền, Ngang, Lời nhạc, Thanh gọn) chọn trực quan",
          "Đóng cửa sổ tự thu gọn xuống System Tray giúp giải phóng RAM tối đa",
        ],
      },
      mobileRow: {
        badge: "Chính thức · Native Android APK v1.0.2",
        title: "Mussy cho Android — Mussy Connect 6 số, Tìm kiếm thông minh & Siêu mượt 120Hz",
        description:
          "Xây dựng hoàn toàn bằng Kotlin, Jetpack Compose & Media3: Mussy Connect ghép đôi tức thì qua PIN 6 số (không cần IP) hoặc quét QR trực tiếp trong app để phát tiếp nhạc 2 chiều với PC, màn hình Tìm kiếm mới giàu nội dung & gợi ý trực tiếp, phát nhạc ~0.3s không còn Source error và tự cập nhật OTA 1 chạm.",
        bullets: [
          "Mussy Connect kết nối siêu nhanh với PC (nhập mã PIN 6 số hoặc quét QR ngay trong app) & phát tiếp nhạc tức thời 2 chiều",
          "Trang Tìm kiếm hoàn toàn mới: gợi ý trực tiếp YouTube Music, xu hướng 1 chạm, nghe lại gần đây, nghệ sĩ & 12 thẻ thể loại ảnh bay",
          "Phát nhạc tức thì (~0.3s) không còn Source error, tự cập nhật OTA 1 chạm (SHA-256) & lời bài hát đa nguồn chuẩn nhịp",
          "Tối ưu 120Hz thực sự: biến hình MiniPlayer↔Player, Dynamic Accent WCAG, ART Baseline Profile & Sound Studio DSP 32-bit",
        ],
        downloadCta: "Tải ngay Android APK",
      },
      desktopSuite: {
        title: "Sinh ra cho thao tác trên Windows",
        description:
          "Mọi công cụ điều khiển nhanh đều được thiết kế gọn nhẹ để đồng hành cùng công việc hay giải trí của bạn.",
        widgetTitle: "Desktop Widget tràn viền · 4 kiểu",
        widgetBody:
          "Chuyển nhanh giữa 4 kiểu ảnh bìa tràn viền (Tràn viền, Ngang, Lời nhạc và Thanh gọn). Tự đồng bộ Sáng/Tối và ghim luôn nổi (Always on Top).",
        lyricsTitle: "Mini Lyrics xuyên chuột (Click-through)",
        lyricsBody:
          "Hiển thị lời bài hát nổi trên mọi cửa sổ làm việc, tùy chỉnh cỡ chữ & độ mờ và tự ẩn hoàn toàn khi bài không có lời.",
        hotkeysTitle: "Phím tắt toàn cục (Global Hotkeys)",
        hotkeysBody:
          "Điều khiển phát/dừng, chuyển bài, bật Widget hay Mini Lyrics ngay cả khi đang ở cửa sổ toàn màn hình.",
        lightDarkTitle: "Chế độ Sáng / Tối & Song ngữ Việt – Anh",
        lightDarkBody:
          "Chuyển đổi giao diện Sáng / Tối và ngôn ngữ mượt mà chỉ với một lần bấm ngay trong phần Cài đặt.",
      },
    },
    playground: {
      efficiency: {
        title: "Lõi Tauri v2 + Rust biên dịch tối ưu",
        description:
          "Dùng WebView2 sẵn có của Windows kết hợp Rust LTO/strip, thu gọn xuống System Tray để nghe nhạc cả ngày mà máy vẫn mát nhẹ.",
        benchmarkNote: "Số liệu tham chiếu đo trên Windows 11 (64-bit)",
        installerLabel: "Dung lượng bộ cài",
        ramActiveLabel: "RAM khi phát nhạc",
        ramTrayLabel: "RAM khi ẩn System Tray",
        mussyLabel: "Mussy (Tauri v2)",
        electronLabel: "App Electron điển hình",
        pillSync: "Đồng bộ YouTube Music",
        pillTray: "Ẩn xuống System Tray",
        pillUpdater: "Tự động cập nhật ký số",
      },
    },
    download: {
      headingLead: "Tải trực tiếp",
      headingAccent: "ngay trong trang này.",
      subtitle:
        "Phiên bản Windows luôn được đồng bộ tự động với GitHub Releases mới nhất. Chọn định dạng bộ cài bạn muốn và bắt đầu tải chỉ với một lần bấm.",
      liveSynced: "Đồng bộ trực tiếp GitHub Releases",
      fallbackSynced: "Sẵn sàng tải từ GitHub Releases",
      windows: {
        name: "Windows 10 / 11",
        arch: "64-bit (x64) · WebView2 tích hợp sẵn",
        status: "Sẵn sàng",
        description:
          "Đầy đủ tính năng: đồng bộ YouTube Music, 4 kiểu Desktop Widget tràn viền, Sound Studio WASAPI, Mini Lyrics xuyên chuột, Global Hotkeys, System Tray và tự cập nhật.",
        formatExe: "Trình cài đặt .exe",
        formatExeBadge: "NSIS · Khuyên dùng",
        formatMsi: "Gói .msi",
        formatMsiBadge: "Windows Installer",
        downloadCta: "Tải trực tiếp ngay",
        downloadingCta: "Đang khởi tạo tải xuống...",
        allReleases: "Xem tất cả tệp trên GitHub",
        downloadsCount: "lượt tải bản này",
        sizeLabel: "Dung lượng",
        versionLabel: "Phiên bản",
        dateLabel: "Phát hành",
      },
      macos: {
        name: "macOS",
        arch: "Apple Silicon (M1–M4) & Intel",
        status: "Đang ra mắt",
        description:
          "Bản Universal .dmg xây dựng gốc trên Tauri v2 cho macOS đang trong giai đoạn hoàn thiện trình điều khiển Media & thanh menu bar.",
        progressLabel: "Tiến độ phát triển",
        progressPct: 72,
        watchCta: "Theo dõi phát hành macOS",
      },
      android: {
        name: "Android (APK)",
        arch: "Android 8.0+ (API 26+) · Tệp APK độc lập đã ký số",
        status: "Sẵn sàng",
        description:
          "Bản v1.0.2 viết bằng Jetpack Compose & Media3: Mussy Connect ghép đôi PIN 6 số + quét QR phát tiếp nhạc tức thời 2 chiều với PC, trang Tìm kiếm khám phá mới kèm gợi ý trực tiếp, phát nhạc ~0.3s hết Source error và cập nhật OTA 1 chạm.",
        downloadCta: "Tải trực tiếp (.APK)",
        downloadingCta: "Đang tải tệp APK...",
        sourceCta: "Xem mã nguồn Android",
        versionLabel: "Phiên bản",
        sizeLabel: "Dung lượng",
      },
      ios: {
        name: "iOS",
        arch: "iPhone & iPad",
        status: "Chưa sẵn sàng",
        description:
          "Phiên bản iOS hiện chưa sẵn sàng triển khai do ràng buộc phân phối App Store và cơ chế phát nền. Lộ trình sẽ được thông báo khi có kế hoạch cụ thể.",
        statusNote: "Chưa mở tải hoặc thử nghiệm TestFlight",
      },
      toast: {
        title: "Đã bắt đầu tải xuống",
        step1: "Mở tệp cài đặt vừa tải xuống ở góc trình duyệt.",
        step2:
          "Nếu Windows SmartScreen hiện cảnh báo cho phần mềm mã nguồn mở mới, chọn \"More info\" → \"Run anyway\".",
        apkStep1: "Mở tệp Mussy-v1.0.2-release.apk vừa tải trong thanh thông báo hoặc Trình quản lý tệp trên điện thoại.",
        apkStep2:
          "Nếu Android hỏi quyền cài ứng dụng không xác định, bật \"Cho phép từ nguồn này\" rồi bấm Cài đặt.",
        fallbackLink: "Tải lại hoặc mở trang GitHub Release",
        close: "Đóng thông báo",
      },
    },
    updates: {
      headingLead: "Các cập nhật mới",
      headingAccent: "& lộ trình sắp tới.",
      subtitle:
        "Mussy được nâng cấp liên tục mỗi tuần dựa trên trải nghiệm thực tế và cập nhật tự động ngay trong ứng dụng.",
      spotlightBadge: "Nổi bật ở phiên bản mới nhất",
      autoUpdaterNote:
        "Người dùng đang cài Mussy sẽ nhận banner cập nhật tự động ngay trong ứng dụng — không cần gỡ cài lại.",
      roadmapTitle: "Lộ trình cập nhật đang triển khai",
      roadmapItems: [
        {
          title: "Android APK chính thức (v1.0.2) & Mussy Connect 2 chiều",
          status: "Đã phát hành",
          tone: "ready" as const,
          detail:
            "Bản v1.0.2 ra mắt Mussy Connect (nhập PIN 6 số không cần IP + quét QR trong app + phát tiếp nhạc tức thời PC ↔ Điện thoại cùng Desktop v1.0.36), đại tu màn hình Tìm kiếm với gợi ý trực tiếp, phát nhạc ~0.3s & cập nhật OTA 1 chạm.",
        },
        {
          title: "Sound Studio DSP & 4 Desktop Widget tràn viền",
          status: "Đã có sẵn",
          tone: "ready" as const,
          detail:
            "Lõi âm thanh Rust WASAPI + DSP chuyên sâu, EQ đa băng tần, Crossfade mượt và 4 kiểu Desktop Widget ảnh bìa tràn viền.",
        },
        {
          title: "macOS Universal Build (.dmg)",
          status: "Đang ra mắt",
          tone: "soon" as const,
          detail:
            "Hoàn thiện hỗ trợ Apple Silicon & Intel, thanh điều khiển Menu Bar và phím tắt media gốc của macOS.",
        },
        {
          title: "Phiên bản iOS (iPhone / iPad)",
          status: "Chưa sẵn sàng",
          tone: "unavailable" as const,
          detail:
            "Đang tạm hoãn — ưu tiên hoàn thiện trải nghiệm Desktop (Windows, macOS) và Android APK trước.",
        },
      ],
    },
    changelog: {
      headingLead: "Lịch sử phiên bản",
      headingAccent: "(Changelog).",
      subtitle:
        "Mọi thay đổi, cải tiến giao diện và bản vá lỗi qua từng phiên bản. Bản mới trên GitHub Releases sẽ tự động xuất hiện tại đây.",
      filters: {
        all: "Tất cả",
        feature: "Tính năng",
        ui: "Giao diện",
        fix: "Sửa lỗi",
        system: "Hệ thống",
      },
      latestBadge: "Mới nhất",
      liveBadge: "Tự đồng bộ từ GitHub",
      platformWindows: "Windows",
      platformAndroid: "Android",
      downloadExe: "Tải .exe",
      downloadMsi: "Tải .msi",
      downloadApk: "Tải .apk",
      viewOnGithub: "Xem trên GitHub",
      emptyFilter: "Không có thay đổi thuộc nhóm này trong phiên bản hiển thị.",
      showAllVersions: "Hiện tất cả phiên bản",
    },
    footer: {
      tagline: "Ứng dụng nghe nhạc mã nguồn mở siêu nhẹ cho Windows — phát triển bởi Nguyễn Tài Phát.",
      links: {
        github: "Mã nguồn GitHub",
        releases: "GitHub Releases",
        issues: "Báo lỗi & Góp ý",
        support: "Ủng hộ tác giả (VietQR)",
      },
      rights: "Phát hành miễn phí & mã nguồn mở.",
    },
    support: {
      title: "Ủng hộ phát triển Mussy",
      subtitle:
        "Mussy hoàn toàn miễn phí và không quảng cáo. Mọi đóng góp đều giúp duy trì cập nhật nhanh hơn cho Windows, macOS và Android.",
      bankLabel: "Ngân hàng",
      bankValue: "TPBank (Tiên Phong Bank)",
      accountLabel: "Số tài khoản",
      holderLabel: "Chủ tài khoản",
      amountLabel: "Chọn nhanh mệnh giá VietQR",
      copy: "Sao chép STK",
      copied: "Đã sao chép",
      anyAmount: "Tùy ý",
      scanHint: "Quét bằng mọi ứng dụng ngân hàng Việt Nam (VietQR 24/7)",
      close: "Đóng",
    },
  },
  en: {
    nav: {
      overview: "Overview",
      experience: "Interface",
      download: "Download",
      updates: "Updates",
      changelog: "Changelog",
      downloadNow: "Download",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      switchTheme: "Toggle Dark / Light theme",
    },
    hero: {
      latestTagPrefix: "Latest release",
      seeChanges: "What's new",
      headlineLead: "Pure music listening,",
      headlineAccent: "weightless by design.",
      description:
        "Mussy is an ultra-lightweight open-source music app for Windows (Tauri v2 & Rust) and Android (Jetpack Compose & Media3). Direct YouTube Music sync, 4 full-bleed Desktop Widgets, 32-bit Sound Studio DSP, synced lyrics, and live Aurora Backdrops.",
      primaryCta: "Download for Windows",
      androidCta: "Download Android APK",
      secondaryCta: "Explore real UI",
      metaFormat: "Windows .exe/.msi · Signed Android .apk",
      metaRequirements: "Windows 10/11 (64-bit) & Android 8.0+ · Free & Open Source",
      highlights: [
        "Tauri v2 + Rust & Native Android",
        "Two-way YouTube Music sync",
        "Sound Studio DSP & Live Aurora",
      ],
    },
    showcase: {
      headingLead: "The real interface,",
      headingAccent: "across desktop & mobile.",
      subtitle:
        "Every preview below is captured straight from Mussy Desktop v1.0.36 on Windows and Mussy Android v1.0.2 on a real device — unified frosted glass and artwork-reactive ambient motion.",
      authenticNote: "Real capture directly from Mussy Desktop v1.0.36 (1280×820)",
      authenticMobileNote: "Real capture directly from Mussy Android v1.0.2 on physical hardware",
      platformDesktop: "Desktop",
      platformMobile: "Mobile",
      mobilePeekBadge: "Android v1.0.2 · View mobile demo",
      zoomLabel: "Inspect full size",
      clickToExpand: "Click to view fullscreen",
      previewLight: "Preview Light",
      previewDark: "Preview Dark",
      prevScreen: "Previous screen",
      nextScreen: "Next screen",
      closePreview: "Close fullscreen preview",
      row1: {
        title: "Fullscreen Cinema Player & Synced Lyrics",
        description:
          "Immerse yourself in a distraction-free listening room: GPU-composited Liquid Aurora blooms softly from album artwork, synchronized lyrics spotlight every line with ±0.5s offset tuning, and Crossfade blends tracks smoothly.",
        bullets: [
          "Liquid Aurora ambient backdrop smoothly adapts GPU lighting to every album cover",
          "Real-time synchronized lyrics with ±0.5s offset calibration and instant paste support",
          "Seamless Crossfade transitions paired with built-in Sound Studio DSP",
        ],
      },
      row2: {
        title: "Curated Discovery, 4 Full-Bleed Widgets & 2-Column Settings",
        description:
          "Explore genres and live charts, pick from 4 full-bleed artwork Desktop Widget presets, customize global hotkeys and glass transparency, and keep your YouTube Music library synced two-way.",
        tabExplore: "Explore & Charts",
        tabSettings: "Widgets & Settings",
        bullets: [
          "Rich genre & mood collections alongside continuously updated trending charts",
          "4 full-bleed artwork Desktop Widget presets (Poster, Cinema, Lyrics, Pill) with live picker",
          "Minimize cleanly to the Windows System Tray to free graphics & memory resources",
        ],
      },
      mobileRow: {
        badge: "Official · Native Android APK v1.0.2",
        title: "Mussy for Android — Mussy Connect Handoff, Smart Search & Silky 120Hz",
        description:
          "Built natively in Kotlin, Jetpack Compose & Media3: Mussy Connect zero-IP 6-digit PIN & built-in QR scanner for instant two-way playback handoff with PC, redesigned Search Hub with live YouTube Music suggestions, ~0.3s zero-Source-error playback, and 1-tap in-app OTA updates.",
        bullets: [
          "Mussy Connect instant PC pairing (6-digit PIN or built-in Camera2 QR scanner) & real-time two-way playback handoff",
          "Redesigned Search Hub: live YouTube Music autocomplete pills, trending keywords, Jump Back In, artists & 12 floating genre cards",
          "Instant ~0.3s playback with silent mid-stream recovery, 1-tap SHA-256 OTA updates & multi-source synced lyrics",
          "True 120Hz optimization: spring MiniPlayer↔Player morph, WCAG Dynamic Accent, ART Baseline Profile & 32-bit DSP",
        ],
        downloadCta: "Download Android APK",
      },
      desktopSuite: {
        title: "Purpose-built for Windows flow",
        description:
          "Every companion control is engineered to stay featherlight alongside work, study, or full-screen gaming.",
        widgetTitle: "Full-Bleed Desktop Widgets · 4 Presets",
        widgetBody:
          "Switch seamlessly between 4 full-bleed artwork presets (Poster, Cinema, Lyrics, and Pill) — synced to Dark/Light mode with Always-on-Top pinning.",
        lyricsTitle: "Click-through Mini Lyrics",
        lyricsBody:
          "Float synchronized lyrics across any app with customizable font size, opacity, click-through lock, and automatic hide when lyrics are unavailable.",
        hotkeysTitle: "Global Hotkeys",
        hotkeysBody:
          "Control play/pause, skip tracks, toggle the Widget or Mini Lyrics even while inside full-screen applications.",
        lightDarkTitle: "Dark / Light Themes & VI–EN Bilingual",
        lightDarkBody:
          "Switch effortlessly between matte studio Dark Mode, crisp Light Mode, and Vietnamese or English in a single click.",
      },
    },
    playground: {
      efficiency: {
        title: "Optimized Tauri v2 + Rust Core",
        description:
          "Leverages Windows native WebView2 paired with LTO-stripped Rust binaries, minimizing cleanly to the System Tray for all-day listening.",
        benchmarkNote: "Reference comparison measured on Windows 11 (64-bit)",
        installerLabel: "Installer footprint",
        ramActiveLabel: "Active playback RAM",
        ramTrayLabel: "System Tray idle RAM",
        mussyLabel: "Mussy (Tauri v2)",
        electronLabel: "Typical Electron app",
        pillSync: "YouTube Music Sync",
        pillTray: "System Tray Mode",
        pillUpdater: "Signed Auto-Updater",
      },
    },
    download: {
      headingLead: "Download directly",
      headingAccent: "right from the web.",
      subtitle:
        "Windows installers stay automatically synchronized with the latest GitHub Release. Pick your preferred format and start downloading in a single click.",
      liveSynced: "Live synced with GitHub Releases",
      fallbackSynced: "Ready via GitHub Releases",
      windows: {
        name: "Windows 10 / 11",
        arch: "64-bit (x64) · Built-in WebView2 support",
        status: "Available",
        description:
          "Full desktop suite: direct YouTube Music sync, 4 full-bleed Desktop Widget presets, Sound Studio WASAPI, click-through Mini Lyrics, Global Hotkeys, System Tray, and signed Auto-Updater.",
        formatExe: ".exe Installer",
        formatExeBadge: "NSIS · Recommended",
        formatMsi: ".msi Package",
        formatMsiBadge: "Windows Installer",
        downloadCta: "Download directly",
        downloadingCta: "Starting download...",
        allReleases: "Browse all assets on GitHub",
        downloadsCount: "downloads on this release",
        sizeLabel: "Size",
        versionLabel: "Version",
        dateLabel: "Released",
      },
      macos: {
        name: "macOS",
        arch: "Apple Silicon (M1–M4) & Intel",
        status: "Coming Soon",
        description:
          "Native Universal .dmg Tauri v2 build for macOS is actively in development with menu bar controls and native media key integration.",
        progressLabel: "Development progress",
        progressPct: 72,
        watchCta: "Watch macOS release",
      },
      android: {
        name: "Android (APK)",
        arch: "Android 8.0+ (API 26+) · Signed standalone APK",
        status: "Available",
        description:
          "v1.0.2 native Android app built with Jetpack Compose & Media3: Mussy Connect zero-IP 6-digit PIN + built-in QR scanner for instant PC↔Phone playback handoff, redesigned Search Hub with live suggestions, ~0.3s playback & 1-tap OTA updates.",
        downloadCta: "Download directly (.APK)",
        downloadingCta: "Starting APK download...",
        sourceCta: "Browse Android source",
        versionLabel: "Version",
        sizeLabel: "Size",
      },
      ios: {
        name: "iOS",
        arch: "iPhone & iPad",
        status: "Not Ready Yet",
        description:
          "iOS is not ready yet due to App Store distribution constraints and background playback policies. Updates will be announced once planned.",
        statusNote: "Not available for download or TestFlight yet",
      },
      toast: {
        title: "Download started",
        step1: "Open the downloaded installer from your browser downloads bar.",
        step2:
          "If Windows SmartScreen prompts for a new open-source binary, choose \"More info\" → \"Run anyway\".",
        apkStep1: "Open Mussy-v1.0.2-release.apk from your Android notification bar or Files app.",
        apkStep2:
          "If Android asks for install permission, enable \"Allow from this source\" and tap Install.",
        fallbackLink: "Retry or open GitHub Release page",
        close: "Dismiss notification",
      },
    },
    updates: {
      headingLead: "Latest updates",
      headingAccent: "& upcoming roadmap.",
      subtitle:
        "Mussy ships continuous refinements shaped by real listening sessions, delivered seamlessly through the signed in-app updater.",
      spotlightBadge: "Highlights in the latest release",
      autoUpdaterNote:
        "Existing Mussy users receive an inline update banner inside the app — zero manual reinstall needed.",
      roadmapTitle: "Active release roadmap",
      roadmapItems: [
        {
          title: "Official Android APK (v1.0.2) & Mussy Connect Handoff",
          status: "Shipped",
          tone: "ready" as const,
          detail:
            "v1.0.2 native APK shipping Mussy Connect (zero-IP 6-digit PIN, built-in QR scanner & real-time PC↔Phone playback handoff with Desktop v1.0.36), redesigned Search Discovery Hub with live suggestions, ~0.3s playback & 1-tap OTA updates.",
        },
        {
          title: "Sound Studio DSP & 4 Full-Bleed Desktop Widgets",
          status: "Shipped",
          tone: "ready" as const,
          detail:
            "Native Rust WASAPI audio core, multi-band EQ, smooth Crossfade, and 4 full-bleed artwork Desktop Widget presets.",
        },
        {
          title: "macOS Universal Build (.dmg)",
          status: "Coming Soon",
          tone: "soon" as const,
          detail:
            "Finishing Apple Silicon & Intel packaging, macOS Menu Bar mini-controller, and native media key hooks.",
        },
        {
          title: "iOS Client (iPhone / iPad)",
          status: "Not Ready Yet",
          tone: "unavailable" as const,
          detail:
            "Currently paused — prioritizing desktop mastery (Windows, macOS) and standalone Android APK first.",
        },
      ],
    },
    changelog: {
      headingLead: "Release history",
      headingAccent: "(Changelog).",
      subtitle:
        "Every feature shipped, visual refinement, and bug fix across versions. Future GitHub Releases automatically appear at the top.",
      filters: {
        all: "All",
        feature: "Features",
        ui: "Interface",
        fix: "Fixes",
        system: "System",
      },
      latestBadge: "Latest",
      liveBadge: "Synced from GitHub",
      platformWindows: "Windows",
      platformAndroid: "Android",
      downloadExe: "Download .exe",
      downloadMsi: "Download .msi",
      downloadApk: "Download .apk",
      viewOnGithub: "View on GitHub",
      emptyFilter: "No entries match this filter in the displayed versions.",
      showAllVersions: "Show all versions",
    },
    footer: {
      tagline: "Ultra-lightweight open-source Windows music app — crafted by Nguyen Tai Phat.",
      links: {
        github: "GitHub Source",
        releases: "GitHub Releases",
        issues: "Issues & Feedback",
        support: "Support Author (VietQR)",
      },
      rights: "Free and open source.",
    },
    support: {
      title: "Support Mussy Development",
      subtitle:
        "Mussy is 100% free with zero ads. Your support accelerates upcoming releases across Windows, macOS, and Android.",
      bankLabel: "Bank",
      bankValue: "TPBank (Tien Phong Bank)",
      accountLabel: "Account Number",
      holderLabel: "Account Holder",
      amountLabel: "Quick VietQR amount",
      copy: "Copy account",
      copied: "Copied",
      anyAmount: "Any",
      scanHint: "Scan with any Vietnamese banking app (VietQR 24/7)",
      close: "Close",
    },
  },
} as const;
