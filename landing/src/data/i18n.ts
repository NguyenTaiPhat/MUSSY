export type Language = "vi" | "en";

export const COPY = {
  vi: {
    nav: {
      overview: "Giới thiệu",
      experience: "Trải nghiệm",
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
      secondaryCta: "Trải nghiệm ngay",
      metaFormat: "Trình cài đặt .exe (NSIS)",
      metaRequirements: "Windows 10 / 11 (64-bit) · Miễn phí & Mã nguồn mở",
      highlights: [
        "Lõi Tauri v2 + Rust siêu nhẹ",
        "Đồng bộ YouTube Music 2 chiều",
        "Tự cập nhật có chữ ký số",
      ],
    },
    stage: {
      windowSubtitle: "Đang phát trực tiếp trên sân khấu mô phỏng",
      listenPrompt: "Bấm Play để nghe âm thanh thực & xem phổ sóng 60fps",
      playingStatus: "Đang phát âm thanh mẫu (CC0)",
      pausedStatus: "Sẵn sàng phát âm thanh mẫu",
      navHome: "Trang chủ",
      navExplore: "Khám phá",
      navLiked: "Đã thích",
      navPlaylists: "Playlist",
      shelfTitle: "Nghe nhanh từ thư viện studio",
      ambientLabel: "Nền màu động",
      syncedLyricsLabel: "Lời đồng bộ thời gian thực",
      repeatOff: "Tắt lặp",
      repeatAll: "Lặp danh sách",
      repeatOne: "Lặp 1 bài",
      muteHint: "Nhạc mẫu CC0 không bản quyền",
    },
    playground: {
      headingLead: "Thiết kế để",
      headingAccent: "chạm vào và cảm nhận.",
      subtitle:
        "Mọi tính năng cốt lõi của Mussy dưới đây đều đang chạy trực tiếp — hãy chuyển đổi Widget, chỉnh độ mờ Mini Lyrics hay bấm thử tổ hợp phím tắt toàn cục.",
      widget: {
        title: "Desktop Widget nổi · 3 chế độ",
        description:
          "Thu gọn Mussy thành thẻ nổi luôn ở trên mọi cửa sổ, tự đổi giao diện Sáng/Tối và đồng bộ nút Lặp lại mượt mà.",
        modes: {
          card: "Thẻ đầy đủ",
          compact: "Thanh gọn",
          vinyl: "Đĩa xoay",
        },
        pinned: "Đã ghim nổi",
        unpinned: "Ghim nổi",
        alwaysOnTop: "Always on Top",
      },
      lyrics: {
        title: "Mini Lyrics xuyên chuột",
        description:
          "Hiển thị lời bài hát đồng bộ ngay trên màn hình làm việc. Khi khóa xuyên chuột, bạn thao tác tự do bên dưới mà không bị vướng.",
        fontSize: "Cỡ chữ",
        opacity: "Độ mờ",
        clickThrough: "Xuyên chuột",
        clickThroughOn: "Đang khóa xuyên chuột — thao tác xuyên qua lời",
        clickThroughOff: "Tự do kéo thả vị trí lời trên màn hình",
        autoHideNote: "Tự ẩn hoàn toàn khi bài không có lời đồng bộ",
      },
      hotkeys: {
        title: "Phím tắt toàn cục (Global Hotkeys)",
        description:
          "Điều khiển nhạc ngay cả khi đang chơi game hay làm việc toàn màn hình. Bấm vào từng phím bên dưới để thử phản hồi trực tiếp.",
        actions: {
          playPause: "Phát / Tạm dừng",
          next: "Bài tiếp theo",
          prev: "Bài trước đó",
          widget: "Đổi kiểu Widget",
          lyrics: "Bật / Tắt lời",
        },
        lastTriggered: "Vừa kích hoạt",
        readyPrompt: "Bấm bất kỳ tổ hợp phím nào để tương tác",
      },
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
          "Bản Universal `.dmg` xây dựng gốc trên Tauri v2 cho macOS đang trong giai đoạn hoàn thiện trình điều khiển Media & thanh menu bar.",
        progressLabel: "Tiến độ phát triển",
        progressPct: 72,
        watchCta: "Theo dõi phát hành macOS",
      },
      android: {
        name: "Android (APK)",
        arch: "Android 10+ · Tệp cài đặt APK độc lập",
        status: "Đang ra mắt",
        description:
          "Phiên bản di động Android phân phối trực tiếp dạng tệp `.apk` nhẹ, hỗ trợ phát nhạc nền mượt và đồng bộ thư viện YouTube Music.",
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
      experience: "Experience",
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
      secondaryCta: "Try interactive demo",
      metaFormat: ".exe installer (NSIS)",
      metaRequirements: "Windows 10 / 11 (64-bit) · Free & Open Source",
      highlights: [
        "Ultra-light Tauri v2 + Rust core",
        "Two-way YouTube Music sync",
        "Signed in-app Auto-Updater",
      ],
    },
    stage: {
      windowSubtitle: "Interactive desktop preview stage",
      listenPrompt: "Press Play for live CC0 studio audio & 60fps spectrum",
      playingStatus: "Playing studio sample track (CC0)",
      pausedStatus: "Ready to play sample audio",
      navHome: "Home",
      navExplore: "Explore",
      navLiked: "Liked",
      navPlaylists: "Playlists",
      shelfTitle: "Quick picks from studio library",
      ambientLabel: "Dynamic Ambient",
      syncedLyricsLabel: "Real-time synced lyrics",
      repeatOff: "Repeat off",
      repeatAll: "Repeat all",
      repeatOne: "Repeat one",
      muteHint: "Royalty-free CC0 preview audio",
    },
    playground: {
      headingLead: "Crafted to be",
      headingAccent: "touched and tested.",
      subtitle:
        "Every core Mussy interaction below is live in your browser — morph between all 3 Desktop Widgets, tune Mini Lyrics opacity, or fire Global Hotkeys.",
      widget: {
        title: "Floating Desktop Widget · 3 Modes",
        description:
          "Float Mussy cleanly above every window, seamlessly synced to Dark/Light mode with Always-on-Top pinning and Repeat controls.",
        modes: {
          card: "Full Card",
          compact: "Compact Bar",
          vinyl: "Vinyl Disc",
        },
        pinned: "Pinned",
        unpinned: "Pin on top",
        alwaysOnTop: "Always on Top",
      },
      lyrics: {
        title: "Click-through Mini Lyrics",
        description:
          "Synchronized lyrics floating directly above your workspace. Lock Click-through mode to interact right underneath without obstruction.",
        fontSize: "Font size",
        opacity: "Opacity",
        clickThrough: "Click-through",
        clickThroughOn: "Click-through locked — pointer passes underneath",
        clickThroughOff: "Unlocked — freely drag lyrics anywhere on screen",
        autoHideNote: "Automatically hides when a track has no synced lyrics",
      },
      hotkeys: {
        title: "Global Hotkeys",
        description:
          "Control playback from full-screen games or focused work apps. Click any keycap below to trigger real playback changes.",
        actions: {
          playPause: "Play / Pause",
          next: "Next track",
          prev: "Previous track",
          widget: "Cycle Widget mode",
          lyrics: "Toggle Lyrics",
        },
        lastTriggered: "Triggered",
        readyPrompt: "Press any shortcut keycap to test live response",
      },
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
          "Native Universal `.dmg` Tauri v2 build for macOS is actively in development with menu bar controls and native media key integration.",
        progressLabel: "Development progress",
        progressPct: 72,
        watchCta: "Watch macOS release",
      },
      android: {
        name: "Android (APK)",
        arch: "Android 10+ · Direct standalone APK",
        status: "Coming Soon",
        description:
          "Lightweight standalone Android `.apk` build is underway with battery-friendly background playback and YouTube Music library sync.",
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
            "Direct `.apk` distribution featuring lightweight background playback, synced lyrics, and Google library sync.",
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
