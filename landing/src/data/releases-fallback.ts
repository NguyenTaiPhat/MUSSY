import type { ReleaseEntry } from "@/types/release";

export const GITHUB_OWNER = "NguyenTaiPhat";
export const GITHUB_REPO = "MUSSY";
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_LATEST_RELEASE_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_API_RELEASES_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=30`;
export const GITHUB_API_COMPARE_BASE_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/compare`;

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
    isLatest: true,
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
