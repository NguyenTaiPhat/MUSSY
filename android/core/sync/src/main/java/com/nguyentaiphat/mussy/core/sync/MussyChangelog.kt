package com.nguyentaiphat.mussy.core.sync

enum class ChangelogCategory {
    FEATURE,
    UI,
    FIX,
    SYSTEM,
}

data class ChangelogItem(
    val category: ChangelogCategory,
    val vi: String,
    val en: String,
)

data class ChangelogEntry(
    val version: String,
    val tag: String,
    val date: String,
    val titleVi: String,
    val titleEn: String,
    val summaryVi: String,
    val summaryEn: String,
    val changes: List<ChangelogItem>,
)

/**
 * Curated bilingual VI/EN release ledger for Mussy Android (v0.3.0-beta → v1.1.1).
 */
object MussyChangelog {
    const val CURRENT_VERSION = "1.1.1"
    const val CURRENT_TAG = "android-v1.1.1"

    val entries: List<ChangelogEntry> = listOf(
        ChangelogEntry(
            version = "1.1.1",
            tag = "android-v1.1.1",
            date = "2027-01-01",
            titleVi = "Mussy Android v1.1.1 — Lời bài hát siêu chuẩn nhịp 6 nguồn, Bù MV & Bluetooth Sync",
            titleEn = "Mussy Android v1.1.1 — 6-Source Ultra-Sync Lyrics, MV Auto-Offset & Bluetooth Sync",
            summaryVi = "Đại tu toàn bộ bộ máy Lời bài hát: đua song song 6 nguồn tăng độ phủ lên mức tối đa, tự bù intro MV qua SponsorBlock, tự co giãn nhịp Slowed/Sped-Up, nhấn giữ 1 chạm khóa nhịp ngay (1-Tap Anchor Sync) và tự bù trễ tai nghe Bluetooth.",
            summaryEn = "Overhauled lyrics engine: parallel 6-source race for maximum song coverage, automatic SponsorBlock MV intro offset, Slowed/Sped-Up time-scaling, 1-Tap Anchor Sync on long-press, and automatic Bluetooth latency compensation.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Đua song song 6 nguồn lời (YouTube Music ANDROID_MUSIC Timed Lyrics, SimpMusic theo videoId, LRCLIB, NetEase YRC/LRC, YouTube Video Captions json3 & Lyrics.ovh) với bảng điểm ưu tiên độ khớp tuyệt đối theo videoId và độ dài ≤ 2s.",
                    "Parallel 6-source lyrics race (YouTube Music ANDROID_MUSIC Timed Lyrics, videoId-keyed SimpMusic, LRCLIB, NetEase YRC/LRC, YouTube TimedText json3 Captions & Lyrics.ovh) scored globally for videoId and duration accuracy.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Tự động bù lệch Intro MV qua SponsorBlock (music_offtopic / intro) và tự co giãn tỷ lệ nhịp (timeScale) cho nhạc Slowed + Reverb / Sped Up / Nightcore để lời chạy khớp từ đầu tới cuối bài.",
                    "Automatic MV intro offset compensation via SponsorBlock (music_offtopic / intro) plus proportional timeScale adjustment for Slowed + Reverb / Sped Up / Nightcore tracks.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Khớp nhịp 1 chạm (1-Tap Anchor Sync): nhấn giữ câu ca sĩ đang hát → bấm Khớp ngay để khóa nhịp chính xác tới 0.05s (±45s); bước chỉnh tinh ±0.1s/±0.5s, nút tải lại lời, badge trạng thái đồng bộ và chế độ Tự cuộn cho lời phẳng.",
                    "1-Tap Anchor Sync: long-press the lyric line being sung to lock beat to 0.05s precision (±45s); fine ±0.1s/±0.5s steppers, reload action, clear sync badges, and Auto-Pace scroll for plain lyrics.",
                ),
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Tự nhận diện tai nghe/loa Bluetooth (A2DP/BLE) để tự lùi lời bài hát bù trễ âm thanh không dây (mặc định −180ms, tùy chỉnh 100–350ms ngay trong Cài đặt).",
                    "Automatic Bluetooth audio output detection (A2DP/BLE) with wireless latency lyrics compensation (−180ms default, tunable 100–350ms in Settings).",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.1.0",
            tag = "android-v1.1.0",
            date = "2026-12-31",
            titleVi = "Mussy Android v1.1.0 — Siêu mượt 120Hz, Biến hình Trình phát & Màu nhấn thích ứng",
            titleEn = "Mussy Android v1.1.0 — 120Hz Performance, Player Morph & Dynamic Accent",
            summaryVi = "Đại tu hiệu năng 120Hz (0 recomposition nền động, tách luồng tiến trình, Coil3 cache + Pre-resolve OPUS + ART Baseline Profile) kết hợp Shared Element Morph MiniPlayer↔Player, Dynamic Accent, cử chỉ vuốt dòng nhạc, Pull-to-Refresh và nút Thả tim trên màn hình khóa.",
            summaryEn = "120Hz performance overhaul (zero-recomposition ambient backdrop, decoupled playback progress, Coil3 cache + OPUS pre-resolve + ART Baseline Profile) paired with Shared Element Player Morph, Dynamic Accent, track swipe gestures, Pull-to-Refresh, and lockscreen Like button.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Tối ưu 120Hz toàn app: đưa AmbientTrackBackdrop, LiquidAuroraOverlay và MiniAudioWaveform vào pha vẽ (0 recomposition/giây), downsample ảnh nền 128px, tách PlaybackProgress flow riêng, cấu hình Coil3 RAM/Disk 128MB + Pre-resolve bài kế tiếp và nhúng ART Baseline Profile.",
                    "App-wide 120Hz optimization: draw-phase zero-recomposition ambient/aurora/waveform, 128px downsampled ambient blur, decoupled PlaybackProgress flow, 128MB Coil3 cache + next-track OPUS pre-resolve, and embedded ART Baseline Profile.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Hiệu ứng biến hình ảnh bìa & khung kính mượt có lò xo (SharedTransitionLayout) giữa MiniPlayer và Trình phát đầy đủ, kéo xuống theo tay trực tiếp và hỗ trợ vuốt lùi Predictive Back chuẩn Android 14–16.",
                    "Spring Shared Element cover & surface morphing between MiniPlayer and Expanded Player, live finger-following drag-to-dismiss, and native Android 14–16 Predictive Back.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Màu nhấn thích ứng theo ảnh bìa chuẩn tương phản WCAG (bật/tắt trong Cài đặt), cử chỉ vuốt trên từng dòng bài hát (vuốt phải Phát tiếp theo, vuốt trái Thích/Bỏ thích kèm haptic), tim nảy lò xo, Pull-to-Refresh ở Trang chủ & Khám phá, và nút Thả tim ngay trên thông báo / màn hình khóa.",
                    "WCAG contrast-safe artwork Dynamic Accent (toggleable in Settings), swipeable track rows (swipe right Play Next, swipe left Like/Unlike with haptics), spring-pop heart button, Home/Explore Pull-to-Refresh, and lockscreen/notification Like action.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Sửa lỗi kẹt khi bấm Trang chủ từ màn Cài đặt, sửa lỗi hủy tìm kiếm hiện thông báo 'StandaloneCoroutine was cancelled' khi gõ nhanh, và sửa trình kiểm tra cập nhật tự động nhận đúng release android-v*.",
                    "Fixed navigation getting stuck when tapping Home from Settings, eliminated 'StandaloneCoroutine was cancelled' flash on rapid search typing, and updated the in-app APK updater to target android-v* releases.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.0.0",
            tag = "v1.0.0",
            date = "2026-12-31",
            titleVi = "Mussy Android v1.0.0 — Recap Studio, Đồng bộ LAN/JSON, Auto-Updater & Release R8",
            titleEn = "Mussy Android v1.0.0 — Recap Studio, LAN/JSON Sync, APK Updater & Release R8",
            summaryVi = "Bản phát hành chính thức v1.0.0 hoàn thiện 100% tính năng ngang hàng Mussy Windows Desktop kèm 6 nâng cấp độc quyền Android và bản build Release R8 tối ưu.",
            summaryEn = "Official v1.0.0 production release reaching full parity with Mussy Windows Desktop plus 6 Android-exclusive upgrades and an R8-optimized Release build.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Recap Studio hoàn chỉnh: thống kê 7 ngày / 30 ngày / Tất cả, Radar Sound DNA 5 trục, biểu đồ nhịp nghe 24 giờ, Top bài hát / Nghệ sĩ và xuất/chia sẻ ảnh Story PNG 1080×1920.",
                    "Full Recap Studio: 7-day / 30-day / All-time analytics, 5-axis Sound DNA radar, 24-hour listening rhythm chart, Top Tracks & Artists, and crisp 1080×1920 Story PNG export/share.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Đồng bộ đa thiết bị: xuất/nhập tệp .mussy-sync.json chuẩn hóa và Đồng bộ Wi-Fi LAN tức thì qua mã QR + Web Portal trực tiếp trên trình duyệt Windows/Mac.",
                    "Cross-device Sync: standardized .mussy-sync.json export/import plus instant Wi-Fi LAN sync via QR code and built-in Web Portal for desktop browsers.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Cập nhật APK tự động trong app từ GitHub Releases (FileProvider), Nhật ký phiên bản song ngữ Việt/Anh và mã VietQR TPBank ủng hộ tác giả.",
                    "In-app GitHub Releases APK Auto-Updater via FileProvider, bilingual VI/EN Changelog viewer, and NAPAS EMVCo VietQR support card.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Nâng cấp màn Đang phát kéo xuống mở thẳng Lời bài hát (VerticalPager), sửa tự trượt lời mượt theo chữ với mặt nạ tan chữ BlendMode.DstIn, thiết kế lại Sound Studio chuẩn Hi-Fi & nền đặc toàn bộ Bottom Sheet.",
                    "Upgraded Now Playing vertical swipe-to-Lyrics flow, fixed hands-free synced lyric auto-scroll with BlendMode.DstIn fade masks, redesigned Hi-Fi Sound Studio console & solid opaque bottom sheets.",
                ),
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Hoàn thiện luật ProGuard/R8 cho Kotlinx.Serialization, Room v4 (MIGRATION_3_4), Media3, Glance Widgets và WebPO @JavascriptInterface.",
                    "Hardened ProGuard/R8 rules for Kotlinx.Serialization, Room v4 (MIGRATION_3_4), Media3, Glance Widgets, and WebPO @JavascriptInterface.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.5.0-rc",
            tag = "v0.5.0-rc",
            date = "2026-12-30",
            titleVi = "4 Widget Màn hình chính, Android Auto, Chế độ Lái xe & Phím cứng",
            titleEn = "4 Home Widgets, Android Auto, Car Mode & Hardware Controls",
            summaryVi = "Đưa Mussy ra màn hình chính Android với 4 kiểu Widget Jetpack Glance, tích hợp Android Auto, giao diện Car Mode OLED nút lớn và điều khiển phím âm lượng / tự phát Bluetooth.",
            summaryEn = "Brought Mussy to the home screen with 4 Jetpack Glance widgets, Android Auto media library browsing, high-contrast OLED Car Mode, volume-key track skip, and Bluetooth Auto-Play.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "4 mẫu Widget màn hình chính Jetpack Glance (Poster, Cinema, Lời nhạc trực tiếp, Thanh gọn Pill) cập nhật tức thì theo bài đang phát.",
                    "4 Jetpack Glance home screen widgets (Poster, Cinema, Live Lyrics, Pill) updating live with playback.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Tích hợp Android Auto MediaLibraryService (5 danh mục duyệt nhạc + tìm kiếm giọng nói) và Chế độ Lái xe (Car Mode) giữ sáng màn hình.",
                    "Android Auto MediaLibraryService (5 browse trees + voice search) and always-on high-contrast Car Mode.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Nhấn giữ phím âm lượng để chuyển bài trước/sau và tự động phát lại nhạc khi kết nối tai nghe hoặc loa xe Bluetooth.",
                    "Volume-key long-press track skipping and automatic playback resume upon Bluetooth device connection.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.4.0-beta",
            tag = "v0.4.0-beta",
            date = "2026-12-30",
            titleVi = "Karaoke 60fps, Tải ngoại tuyến, Nền Aurora AGSL & Bộ giải mã WebPO",
            titleEn = "60fps Karaoke Lyrics, Offline Downloads, AGSL Aurora & WebPO Resolver",
            summaryVi = "Hoàn thiện lời bài hát Karaoke 4 tầng nguồn, tải nhạc ngoại tuyến bằng bộ giải mã Chromium WebPO vượt chặn 1MB của YouTube 2026, nền động AGSL và chuyển ngôn ngữ Việt/Anh tức thì.",
            summaryEn = "Shipped 4-tier synced Karaoke lyrics, offline downloads powered by Chromium WebView BotGuard WebPO resolver, AGSL liquid aurora shader, and live instant VI/EN localization.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Lời bài hát 4 tầng (NetEase YRC, LRCLIB, YTM, Lyrics.ovh) hỗ trợ quét chữ 60fps, chỉnh độ lệch ±0.5s, tìm khớp lời & dán lời tùy chỉnh.",
                    "4-tier synced lyrics cascade (NetEase YRC, LRCLIB, YTM, Lyrics.ovh) with 60fps karaoke sweep, ±0.5s offset, manual match & custom paste.",
                ),
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Tích hợp bộ giải mã Chromium WebView BotGuard WebPO + tải ngoại tuyến nguyên tử & bộ đệm LRU giới hạn dung lượng.",
                    "Embedded Chromium WebView BotGuard WebPO resolver plus atomic offline downloads and bounded LRU stream cache.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Nền cực quang AGSL RuntimeShader (Android 13+) và chuyển đổi ngôn ngữ Tiếng Việt / English ngay lập tức không cần khởi động lại.",
                    "AGSL RuntimeShader liquid aurora backdrop (Android 13+) and live instant Vietnamese/English switching.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.3.0-beta",
            tag = "v0.3.0-beta",
            date = "2026-12-30",
            titleVi = "Sound Studio PCM 32-bit DSP, Dual-Deck Crossfade & SponsorBlock",
            titleEn = "Sound Studio 32-bit PCM DSP, Dual-Deck Crossfade & SponsorBlock",
            summaryVi = "Chuyển thể 1:1 lõi xử lý âm thanh PCM 32-bit của Mussy Desktop lên Android kèm Crossfade 2 kênh, AutoEQ >5.000 tai nghe, SponsorBlock tự động và Bluetooth Auto-Profile.",
            summaryEn = "1:1 zero-allocation port of Mussy Desktop's 32-bit PCM DSP chain plus Dual-Deck equal-power crossfade, 5,000+ AutoEQ profiles, SponsorBlock auto-skip, and Bluetooth Auto-Profile.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Chuỗi DSP 32-bit thực: 10-Band RBJ Biquad EQ, Không gian 3D Mid/Side, 8D Binaural, 4 phòng Reverb Schroeder, Stereo Delay lọc ấm 3.2 kHz và Loudness Soft-Clipper.",
                    "Native 32-bit PCM DSP chain: 10-Band RBJ Biquad EQ, Mid/Side 3D Spatial, 8D Binaural, 4-room Schroeder Reverb, warm 3.2 kHz Stereo Delay, and Loudness Soft-Clipper.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Chồng âm 2 kênh đồng công suất (0–12s), tốc độ/cao độ độc lập (Slowed/Nightcore), Skip Silence, SponsorBlock và hẹn giờ tắt nhỏ dần 5 giây.",
                    "Dual-Deck equal-power Crossfade (0–12s), independent speed/pitch (Slowed/Nightcore), Skip Silence, SponsorBlock, and 5s fade-out Sleep Timer.",
                ),
            ),
        ),
    )
}
