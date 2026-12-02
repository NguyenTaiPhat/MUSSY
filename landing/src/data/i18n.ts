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
        "Mussy là ứng dụng nghe nhạc mã nguồn mở cho Windows xây dựng trên Tauri v2 & Rust. Đồng bộ trực tiếp YouTube Music, 3 chế độ Desktop Widget nổi, Mini Lyrics xuyên chuột và nền màu động theo từng bản nhạc.",
      primaryCta: "Tải ngay cho Windows",
      secondaryCta: "Xem giao diện thật",
      metaFormat: "Trình cài đặt .exe (NSIS)",
      metaRequirements: "Windows 10 / 11 (64-bit) · Miễn phí & Mã nguồn mở",
      highlights: [
        "Lõi Tauri v2 + Rust siêu nhẹ",
        "Đồng bộ YouTube Music 2 chiều",
        "Tự cập nhật có chữ ký số",
      ],
    },
    showcase: {
      headingLead: "Giao diện thật,",
      headingAccent: "chăm chút đến từng chi tiết.",
      subtitle:
        "Toàn bộ hình ảnh dưới đây được chụp trực tiếp từ ứng dụng Mussy Desktop trên Windows — mượt mà ở cả chế độ Tối lẫn Sáng.",
      authenticNote: "Ảnh chụp trực tiếp từ ứng dụng Mussy Desktop (1280×820)",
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
          "Đắm chìm trong không gian nghe nhạc không xao nhãng: nền màu động lan tỏa tự nhiên từ ảnh bìa bài hát, lời bài hát đồng bộ nổi bật từng câu kèm thanh chỉnh độ trễ và chồng âm Crossfade mượt mà.",
        bullets: [
          "Nền màu động (Dynamic Ambient Backdrop) tự chuyển tông theo từng ảnh bìa",
          "Lời bài hát đồng bộ thời gian thực, cho phép chỉnh lệch ±0.5s hoặc dán lời nhanh",
          "Chồng âm (Crossfade) liền mạch giữa các bài và hẹn giờ tắt nhạc thông minh",
        ],
      },
      row2: {
        title: "Khám phá âm nhạc & Đồng bộ tài khoản YouTube Music",
        description:
          "Đăng nhập Google an toàn bằng cửa sổ bảo mật lưu cục bộ trong Windows Credential Manager để đồng bộ Trang chủ đề xuất, Bài hát đã thích, Playlist, Trang nghệ sĩ và nút Thích hai chiều.",
        tabExplore: "Khám phá & BXH",
        tabSettings: "Cài đặt & Tối ưu RAM",
        bullets: [
          "Kho thể loại & tâm trạng đa dạng kèm Bảng xếp hạng thịnh hành cập nhật liên tục",
          "Dán trực tiếp đường dẫn YouTube để phát ngay hoặc thêm vào hàng chờ",
          "Đóng cửa sổ tự thu gọn xuống System Tray giúp giải phóng RAM tối đa",
        ],
      },
      desktopSuite: {
        title: "Sinh ra cho thao tác trên Windows",
        description:
          "Mọi công cụ điều khiển nhanh đều được thiết kế gọn nhẹ để đồng hành cùng công việc hay giải trí của bạn.",
        widgetTitle: "Desktop Widget nổi · 3 chế độ",
        widgetBody:
          "Chuyển nhanh giữa Thẻ đầy đủ, Thanh gọn và Đĩa xoay Vinyl. Tự đồng bộ Sáng/Tối, ghim luôn nổi (Always on Top) và hiển thị lời ngay dưới widget.",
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
          "Đầy đủ tính năng: đồng bộ YouTube Music, 3 kiểu Desktop Widget nổi, Mini Lyrics xuyên chuột, Global Hotkeys, System Tray và tự cập nhật.",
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
        arch: "Android 10+ · Tệp cài đặt APK độc lập",
        status: "Đang ra mắt",
        description:
          "Phiên bản di động Android phân phối trực tiếp dạng tệp .apk nhẹ, hỗ trợ phát nhạc nền mượt và đồng bộ thư viện YouTube Music.",
        progressLabel: "Tiến độ phát triển",
        progressPct: 60,
        watchCta: "Theo dõi phát hành APK",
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
          title: "macOS Universal Build (.dmg)",
          status: "Đang ra mắt",
          tone: "soon" as const,
          detail:
            "Hoàn thiện hỗ trợ Apple Silicon & Intel, thanh điều khiển Menu Bar và phím tắt media gốc của macOS.",
        },
        {
          title: "Android APK độc lập",
          status: "Đang ra mắt",
          tone: "soon" as const,
          detail:
            "Đóng gói bản APK cài trực tiếp với trình phát nền tiết kiệm pin, lời đồng bộ và đồng bộ tài khoản Google.",
        },
        {
          title: "Cân bằng âm thanh (Studio EQ) & Chia sẻ Preset",
          status: "Tiếp theo",
          tone: "ready" as const,
          detail:
            "Tinh chỉnh EQ 10 băng tần ngay trên trình phát và lưu cấu hình âm thanh riêng cho từng tai nghe.",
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
      downloadExe: "Tải .exe",
      downloadMsi: "Tải .msi",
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
        "Mussy is an ultra-lightweight open-source Windows music app crafted with Tauri v2 & Rust. Native YouTube Music sync, 3 floating Desktop Widget styles, click-through Mini Lyrics, and Dynamic Ambient Backdrops.",
      primaryCta: "Download for Windows",
      secondaryCta: "Explore real UI",
      metaFormat: ".exe installer (NSIS)",
      metaRequirements: "Windows 10 / 11 (64-bit) · Free & Open Source",
      highlights: [
        "Ultra-light Tauri v2 + Rust core",
        "Two-way YouTube Music sync",
        "Signed in-app Auto-Updater",
      ],
    },
    showcase: {
      headingLead: "The real interface,",
      headingAccent: "crafted to the last pixel.",
      subtitle:
        "Every preview below is captured straight from the real Mussy Desktop application on Windows — effortless across both Dark and Light modes.",
      authenticNote: "Real capture directly from Mussy Desktop (1280×820)",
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
          "Immerse yourself in a distraction-free listening room: Dynamic Ambient lighting blooms softly from album artwork, synchronized lyrics spotlight every line with offset tuning, and Crossfade blends tracks smoothly.",
        bullets: [
          "Dynamic Ambient Backdrop smoothly adapts interface lighting to every album cover",
          "Real-time synchronized lyrics with ±0.5s offset calibration and instant paste support",
          "Seamless Crossfade transitions paired with a built-in Sleep Timer",
        ],
      },
      row2: {
        title: "Curated Discovery & Native YouTube Music Sync",
        description:
          "Sign in securely via Google stored locally inside Windows Credential Manager to keep your Home recommendations, Liked songs, Playlists, Artist views, and Likes synced two-way.",
        tabExplore: "Explore & Charts",
        tabSettings: "Settings & RAM",
        bullets: [
          "Rich genre & mood collections alongside continuously updated trending charts",
          "Paste any YouTube music link directly to play or queue immediately",
          "Minimize cleanly to the Windows System Tray to free graphics & memory resources",
        ],
      },
      desktopSuite: {
        title: "Purpose-built for Windows flow",
        description:
          "Every companion control is engineered to stay featherlight alongside work, study, or full-screen gaming.",
        widgetTitle: "Floating Desktop Widget · 3 Modes",
        widgetBody:
          "Switch seamlessly between Full Card, Compact Bar, and Vinyl Disc — synced to Dark/Light mode with Always-on-Top pinning and inline lyrics.",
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
          "Full desktop suite: direct YouTube Music sync, 3 floating Desktop Widget styles, click-through Mini Lyrics, Global Hotkeys, System Tray, and signed Auto-Updater.",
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
        arch: "Android 10+ · Direct standalone APK",
        status: "Coming Soon",
        description:
          "Lightweight standalone Android .apk build is underway with battery-friendly background playback and YouTube Music library sync.",
        progressLabel: "Development progress",
        progressPct: 60,
        watchCta: "Watch APK release",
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
          title: "macOS Universal Build (.dmg)",
          status: "Coming Soon",
          tone: "soon" as const,
          detail:
            "Finishing Apple Silicon & Intel packaging, macOS Menu Bar mini-controller, and native media key hooks.",
        },
        {
          title: "Standalone Android APK",
          status: "Coming Soon",
          tone: "soon" as const,
          detail:
            "Direct .apk distribution featuring lightweight background playback, synced lyrics, and Google library sync.",
        },
        {
          title: "Studio 10-Band EQ & Headphone Presets",
          status: "Up Next",
          tone: "ready" as const,
          detail:
            "Precision 10-band equalizer integrated inside the player with shareable presets for different headphones.",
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
      downloadExe: "Download .exe",
      downloadMsi: "Download .msi",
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
