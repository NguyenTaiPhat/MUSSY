import type { ReleaseEntry } from "@/types/release";

export const GITHUB_OWNER = "NguyenTaiPhat";
export const GITHUB_REPO = "MUSSY";
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_LATEST_RELEASE_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_API_RELEASES_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=12`;

export const CURATED_RELEASES: ReleaseEntry[] = [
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
    assets: {
      exe: {
        name: "Mussy_1.0.4_x64-setup.exe",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.4/Mussy_1.0.4_x64-setup.exe`,
        sizeBytes: null,
        downloadCount: 0,
        format: "exe",
      },
      msi: {
        name: "Mussy_1.0.4_x64_en-US.msi",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.4/Mussy_1.0.4_x64_en-US.msi`,
        sizeBytes: null,
        downloadCount: 0,
        format: "msi",
      },
    },
    totalDownloads: 0,
    isLatest: true,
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
    assets: {
      exe: {
        name: "Mussy_1.0.3_x64-setup.exe",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.3/Mussy_1.0.3_x64-setup.exe`,
        sizeBytes: null,
        downloadCount: 0,
        format: "exe",
      },
      msi: {
        name: "Mussy_1.0.3_x64_en-US.msi",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.3/Mussy_1.0.3_x64_en-US.msi`,
        sizeBytes: null,
        downloadCount: 0,
        format: "msi",
      },
    },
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
    assets: {
      exe: {
        name: "Mussy_1.0.2_x64-setup.exe",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.2/Mussy_1.0.2_x64-setup.exe`,
        sizeBytes: null,
        downloadCount: 0,
        format: "exe",
      },
      msi: {
        name: "Mussy_1.0.2_x64_en-US.msi",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.2/Mussy_1.0.2_x64_en-US.msi`,
        sizeBytes: null,
        downloadCount: 0,
        format: "msi",
      },
    },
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
    assets: {
      exe: {
        name: "Mussy_1.0.1_x64-setup.exe",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.1/Mussy_1.0.1_x64-setup.exe`,
        sizeBytes: null,
        downloadCount: 0,
        format: "exe",
      },
      msi: {
        name: "Mussy_1.0.1_x64_en-US.msi",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.1/Mussy_1.0.1_x64_en-US.msi`,
        sizeBytes: null,
        downloadCount: 0,
        format: "msi",
      },
    },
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
      vi: "Phiên bản đầu tiên của ứng dụng nghe nhạc Windows siêu nhẹ xây dựng bằng Tauri v2 (Rust + WebView2) & React 19 với đầy đủ đồng bộ YouTube Music, 3 kiểu Widget và Mini Lyrics.",
      en: "First public Windows desktop release powered by Tauri v2 (Rust + WebView2) and React 19 with two-way YouTube Music sync, 3 floating Widget modes, click-through Mini Lyrics, and Auto-Updater.",
    },
    highlights: [
      {
        vi: "Đồng bộ 2 chiều YouTube Music + Nền màu động theo ảnh bìa",
        en: "Two-way YouTube Music sync + Dynamic Ambient Backdrop",
      },
      {
        vi: "3 chế độ Desktop Widget nổi + Mini Lyrics xuyên chuột",
        en: "3 floating Desktop Widget styles + Click-through Mini Lyrics",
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
        category: "feature",
        text: {
          vi: "Mini Lyrics đồng bộ thời gian thực, hỗ trợ Xuyên chuột (Click-through), chỉnh cỡ chữ & độ mờ và tự ẩn khi bài không có lời.",
          en: "Real-time synced Mini Lyrics overlay with click-through mode, customizable font size & opacity, and auto-hide.",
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
    assets: {
      exe: {
        name: "Mussy_1.0.0_x64-setup.exe",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.0/Mussy_1.0.0_x64-setup.exe`,
        sizeBytes: null,
        downloadCount: 0,
        format: "exe",
      },
      msi: {
        name: "Mussy_1.0.0_x64_en-US.msi",
        url: `${GITHUB_RELEASES_URL}/download/v1.0.0/Mussy_1.0.0_x64_en-US.msi`,
        sizeBytes: null,
        downloadCount: 0,
        format: "msi",
      },
    },
    totalDownloads: 0,
    isLatest: false,
  },
];
