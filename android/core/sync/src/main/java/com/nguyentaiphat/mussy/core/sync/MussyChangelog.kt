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
 * Curated bilingual VI/EN release ledger for Mussy Android (v0.3.0-beta → v1.0.4).
 */
object MussyChangelog {
    const val CURRENT_VERSION = "1.0.4"
    const val CURRENT_TAG = "android-v1.0.4"

    val entries: List<ChangelogEntry> = listOf(
        ChangelogEntry(
            version = "1.0.4",
            tag = "android-v1.0.4",
            date = "2027-01-02",
            titleVi = "Mussy Android v1.0.4 — Gợi ý theo gu, Sửa 4 Widget, Online/Offline & Chuyển bài 1:1",
            titleEn = "Mussy Android v1.0.4 — Personalized Quick Play, Fixed Widgets, Online/Offline & 1:1 Swipe Motion",
            summaryVi = "Cá nhân hóa hoàn toàn Gợi ý phát ngay theo gu âm nhạc đã chọn, sửa triệt để 4 widget màn hình chính không còn bị kẹt bài cũ, thêm trạng thái Online/Offline trực tiếp toàn app, vá lỗi bấm Nghệ sĩ tương tự và nâng cấp hiệu ứng chuyển bài 1:1 dưới ngón tay + chuyển lời bài hát mượt.",
            summaryEn = "Personalizes Quick Play strictly from your chosen taste profile, fixes all 4 Home Screen widgets sticking on old tracks, adds live Online/Offline status across the app, fixes tapping Related Artists, and upgrades 1:1 finger-follow track transitions & smooth lyrics switching.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Gợi ý phát ngay theo gu cá nhân (SearchViewModel + SearchScreen): lấy từ UserTasteProfile (nghệ sĩ, thể loại, 3–5 bài tủ) kết hợp bài đã thích & lịch sử nghe thay vì ngẫu nhiên, kèm nút 1 chạm Chọn lại gu.",
                    "Personalized Quick Play (SearchViewModel + SearchScreen): ranks tracks, artists, genres & keywords strictly from your UserTasteProfile and listening history instead of random order, with a 1-tap Edit Taste button.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Sửa triệt để toàn bộ 4 Widget màn hình chính (Poster, Cinema, Lyrics, Pill): chuyển sang quan sát reactive StateFlow + PreferencesGlanceStateDefinition bên trong provideContent, tách tên file ảnh bìa theo hash URL để hết dính bài/ảnh cũ, gửi explicit broadcast và tự khôi phục phiên khi bấm Play/Next/Prev từ màn hình chính.",
                    "Fixed all 4 Home Screen widgets (Poster, Cinema, Lyrics, Pill): moved reactive StateFlow + PreferencesGlanceStateDefinition reads inside provideContent, content-addressed cover files to eliminate stale artwork, switched to explicit broadcasts, and added automatic session restore for widget buttons.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Trạng thái Online / Offline trực tiếp toàn app (NetworkStatusMonitor + MussyNavHost + HomeScreen): hiển thị chip Online/Offline trên Trang chủ, thanh thông báo ngoại tuyến kèm nút mở nhanh Thư viện nghe nhạc đã tải và tự nạp lại khi có mạng.",
                    "Live Online / Offline status (NetworkStatusMonitor + MussyNavHost + HomeScreen): compact Home Online/Offline pill plus global offline banner with a 1-tap Library shortcut and automatic recovery when back online.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Sửa dứt điểm lỗi bấm Nghệ sĩ tương tự trong trang Nghệ sĩ (MussyNavHost + ArtistScreen + ArtistViewModel + YtmRepository): tách pushDetailRoute khỏi launchSingleTop để mở trang nghệ sĩ mới mượt mà, xử lý mã MPLAUC và bổ sung fallback tự tìm hồ sơ nghệ sĩ trên YouTube Music.",
                    "Fixed Related Artists failing to open from Artist pages (MussyNavHost + ArtistScreen + ArtistViewModel + YtmRepository): pushes new detail backstack entries without launchSingleTop reuse, strips MPLA prefixes, and falls back to YouTube Music search synthesis when needed.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Nâng cấp hiệu ứng chuyển bài 120Hz (Gói A + C): kéo ngang Live Peek 1:1 thấy bìa bài kế/bài trước dưới ngón tay (prefetch sẵn cả prev & next), Breathing Cover khi Pause/Play, tách pha chữ 45ms/85ms, nút Play morph squircle, Next/Prev nhún lò xo, Elastic Scrubber và chuyển lời bài hát mượt không trắng khung.",
                    "120Hz track & lyrics motion upgrade: 1:1 finger-follow Live Peek for next/prev covers (dual prev+next prefetch), Breathing Cover on Pause/Play, 45ms/85ms text stagger, squircle Play morph, directional Next/Prev spring kick, Elastic Scrubber, and smooth fade-up/rise-in lyrics transitions.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.0.3",
            tag = "android-v1.0.3",
            date = "2027-01-02",
            titleVi = "Mussy Android v1.0.3 — Trang Nghệ sĩ tải nhẹ (Tải thêm) & Bấm thẳng nghệ sĩ ft.",
            titleEn = "Mussy Android v1.0.3 — Lighter Artist Pagination & Clickable Feat. Artists",
            summaryVi = "Tối ưu trang Nghệ sĩ chỉ hiển thị gọn 8 bài đầu kèm nút Tải thêm (+12 bài/lần) & Thu gọn cho mượt máy và dễ lướt xuống Album/Nghệ sĩ tương tự; đồng thời cho phép chạm trực tiếp vào tên nghệ sĩ ft. ngay trên bài hát để mở trang nghệ sĩ đó.",
            summaryEn = "Streamlines Artist pages to show 8 tracks upfront with Load more (+12) and Show less controls so scrolling to Albums and Related Artists is effortless, plus makes featured (ft.) artists directly tappable across titles, track rows, player, and action sheets.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Phân trang nhẹ trang Nghệ sĩ (ArtistScreen): chỉ hiển thị trước 8 bài hát thay vì đổ toàn bộ danh sách, kèm nút Tải thêm (+12 · còn X bài) và nút Thu gọn (tự đặt lại khi đổi nghệ sĩ hoặc lọc/sắp xếp).",
                    "Lightweight Artist page pagination (ArtistScreen): renders 8 tracks initially instead of dumping the full catalog, with Load more (+12) and Show less controls that cleanly reset on filter or artist changes.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Bấm trực tiếp nghệ sĩ ft. trên bài hát (ArtistCreditsParser + ClickableArtistCredits): tự tách mọi nghệ sĩ kết hợp (ft., feat., cùng với, với, &, x) để chạm mở ngay trang nghệ sĩ feat trên ArtistScreen, Album, Playlist, Tìm kiếm, Khám phá, Thư viện, Trình phát lớn và bảng tùy chọn ⋮.",
                    "Directly tappable featured (ft.) artists (ArtistCreditsParser + ClickableArtistCredits): parses collaborating artists across titles and subtitles so tapping any ft. guest opens their artist profile from Artist, Album, Playlist, Search, Explore, Library, Expanded Player, and the ⋮ action sheet.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.0.2",
            tag = "android-v1.0.2",
            date = "2027-01-01",
            titleVi = "Mussy Android v1.0.2 — Mussy Connect (PIN 6 số + Quét QR + Phát tiếp) & Nâng cấp Tìm kiếm",
            titleEn = "Mussy Android v1.0.2 — Mussy Connect (6-Digit PIN, QR Scanner & Handoff) + Rich Search Hub",
            summaryVi = "Ra mắt Mussy Connect kết nối siêu nhanh với Mussy Desktop qua mã PIN 6 số (tự tìm trong LAN không cần gõ IP) hoặc quét QR trực tiếp bằng camera trong app, tự động phát tiếp bài đang nghe đúng mili-giây theo thời gian thực; đồng thời làm mới hoàn toàn trang Tìm kiếm với gợi ý trực tiếp và nội dung khám phá phong phú.",
            summaryEn = "Introduces Mussy Connect for instant pairing with Mussy Desktop via 6-digit PIN (zero-config LAN discovery) or built-in Camera2 QR scanner with real-time millisecond playback handoff, plus a completely redesigned Search Hub with live YouTube Music suggestions and rich discovery shelves.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Mussy Connect kết nối tức thời với PC (Desktop v1.0.36): tự dò máy tính cùng mạng Wi-Fi qua UDP (cổng 45679), chỉ cần nhập mã PIN 6 số hoặc mở máy quét QR tích hợp ngay trong app (Camera2 + ZXing) là ghép đôi liền — thêm nút truy cập nhanh ngay thanh trên cùng Trang chủ.",
                    "Mussy Connect instant PC pairing (Desktop v1.0.36): zero-config UDP LAN discovery (port 45679) lets you pair with just a 6-digit PIN or the built-in Camera2 + ZXing QR scanner, plus a live quick-access Connect button on the Home header.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Phát tiếp & đồng bộ nhạc trực tiếp 2 chiều (PC ↔ Điện thoại): ghép đôi xong tự đồng bộ bài đang phát đúng vị trí thời gian, tự bám theo đổi bài/tạm dừng/tua ở mọi màn hình (không còn ngắt kết nối khi rời Cài đặt), có nút 1 chạm chuyển loa và cơ chế chống phát đè 2 máy.",
                    "Real-time two-way playback continuity (PC ↔ Phone): automatically picks up the active track and millisecond position across screens via global MussyConnectCoordinator (no longer drops when leaving Settings), with 1-tap speaker handoff and echo-loop protection.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Đại tu màn hình Tìm kiếm: không còn khoảng trống khi chưa gõ — bổ sung gợi ý từ khóa autocomplete trực tiếp từ YouTube Music, Xu hướng tìm kiếm 1 chạm, Nghe lại gần đây, Nghệ sĩ đang theo dõi & nổi bật, lưới 12 thẻ thể loại ảnh bay và danh sách Gợi ý phát ngay.",
                    "Redesigned Search Discovery Hub: eliminates the blank idle screen with live YouTube Music autocomplete pills, 1-tap trending search keywords, Jump Back In recent plays, followed & featured artists, 12 floating mood/genre cards, and instant Quick Play tracks.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.0.1",
            tag = "android-v1.0.1",
            date = "2027-01-01",
            titleVi = "Mussy Android v1.0.1 — Vá triệt để Source error & Tăng tốc phát nhạc tức thì",
            titleEn = "Mussy Android v1.0.1 — Zero Source Error & Instant Track Loading",
            summaryVi = "Khắc phục triệt để tình trạng bấm phát nhạc bị lỗi đỏ Source error hoặc quay tải quá lâu: khởi động sẵn WebPO ngầm ngay khi mở app, rút gọn thời gian nhận link nhạc xuống còn ~0.3 giây và tự làm mới luồng ngầm nếu YouTube ngắt giữa bài.",
            summaryEn = "Eliminated red Source error playback failures and slow track loading: pre-warms WebPO silently at startup, cuts track resolution time down to ~0.3 seconds, and seamlessly refreshes chunks mid-song if YouTube interrupts playback.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Xóa sổ chuỗi thử 50–60+ yêu cầu HTTP tuần tự và vòng lặp thử lại 3 lần (gây treo tải tới 66 giây): kiểm tra byte cuối EOF ngay request đầu (~120ms), dừng ngay profile bị YouTube chặn 403, bỏ 2 client cũ đã chết và đua song song ANDROID_VR 1.65.10 cùng IOS 20.14.2.",
                    "Eliminated 50–60+ sequential HTTP probes and the triple 22s retry waterfall: probes EOF first in 1 request (~120ms), aborts blocked profiles on the first 403, removes dead embedded clients, and races ANDROID_VR 1.65.10 & IOS 20.14.2 in parallel.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Nâng cấp toàn diện WebPO resolver: lấy visitorData thật qua /sw.js_data, gửi kèm serviceIntegrityDimensions.poToken vào /player, tự dự phòng giữa token theo videoId và visitorData trên cùng URL giải mã, gộp request trùng bằng singleflight và tự khởi động sẵn ngầm 1.2 giây sau khi mở ứng dụng.",
                    "Overhauled WebPO resolver: fetches real visitorData via /sw.js_data, sends serviceIntegrityDimensions.poToken to /player, tests videoId-bound and visitorData-bound tokens on the same deciphered URL, deduplicates concurrent calls via singleflight, and pre-warms silently 1.2s after launch.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Bổ sung tự hồi phục mượt ngay trong trình đọc chunk 512 KB (MussyChunkedDataSource): tự động đổi sang WebPO và đọc tiếp đúng vị trí byte nếu gặp HTTP 403/410 hoặc rớt mạng 5xx giữa bài — ngăn dứt điểm lỗi đỏ Source error trên ExoPlayer.",
                    "Added seamless mid-stream recovery inside the 512 KB chunk reader (MussyChunkedDataSource): automatically refreshes via WebPO and resumes at the exact byte offset on mid-song HTTP 403/410 or transient 5xx/socket drops, eliminating ExoPlayer Source errors.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "1.0.0",
            tag = "android-v1.0.0",
            date = "2027-01-01",
            titleVi = "Mussy Android v1.0.0 — Bản Chính Thức (Tự cập nhật OTA, 120Hz & Lời đa nguồn)",
            titleEn = "Mussy Android v1.0.0 — Official Release (OTA Auto-Update, 120Hz & Multi-Source Lyrics)",
            summaryVi = "Bản phát hành chính thức v1.0.0 hoàn chỉnh nhất của Mussy Android (hội tụ toàn bộ bản thử nghiệm Beta): bổ sung hệ thống tự động thông báo & cập nhật 1 chạm trong app (OTA + thông báo nền 12h + xác thực SHA-256), tối ưu 120Hz thực sự và bộ máy Lời bài hát siêu chuẩn nhịp đa nguồn.",
            summaryEn = "Official v1.0.0 production release consolidating every Beta milestone: adds 1-tap in-app OTA auto-updates (12h background notifications + SHA-256 checksum), true 120Hz performance, and the parallel multi-source Ultra-Sync Lyrics engine.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Tự động cập nhật 1 chạm trong app (OTA): tự kiểm tra bản mới qua manifest tốc độ cao không giới hạn lượt gọi, tự hiện bảng cập nhật kèm % tải, xác thực SHA-256, tự tiếp tục cài đặt sau khi cấp quyền nguồn và gửi thông báo nền định kỳ mỗi 12 giờ (WorkManager).",
                    "1-tap in-app OTA Auto-Updater: rate-limit-free manifest check on launch, bottom sheet with live progress & SHA-256 verification, automatic install resume after granting source permission, and 12h background update notifications via WorkManager.",
                ),
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Bộ máy Lời bài hát đua song song đa nguồn (YouTube Music Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube Captions json3 & Lyrics.ovh) + tự bù intro MV SponsorBlock, co giãn nhịp Slowed/Sped-Up, nhấn giữ 1 chạm khóa nhịp (±0.05s) và tự bù trễ tai nghe Bluetooth (−180ms).",
                    "Parallel multi-source lyrics engine (YouTube Music Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube json3 Captions & Lyrics.ovh) with SponsorBlock MV auto-offset, Slowed/Sped-Up scaling, 1-Tap Anchor Sync (±0.05s), and automatic Bluetooth latency compensation (−180ms).",
                ),
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Kiến trúc siêu mượt 120Hz: 0 recomposition nền động/Aurora/sóng nhạc, tách luồng PlaybackProgress, Coil3 RAM/Disk 128 MB, tự pre-resolve luồng OPUS bài kế tiếp và nhúng sẵn ART Baseline Profile (baseline.prof) trong bản Release R8.",
                    "True 120Hz pipeline: zero-recomposition ambient/aurora/waveform, decoupled PlaybackProgress flow, 128 MB Coil3 cache, next-track OPUS pre-resolve, and embedded ART Baseline Profile in the signed R8 Release APK.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Biến hình ảnh bìa & khung kính MiniPlayer↔Player có lò xo (SharedTransitionLayout + Predictive Back Android 14–16), màu nhấn thích ứng WCAG theo ảnh bìa, vuốt dòng bài hát (Phát tiếp / Thích), 12 thẻ thể loại 3 ảnh bay GPU, Sound Studio DSP 32-bit, Recap Studio, Đồng bộ LAN/JSON, 4 Widget Glance & Android Auto.",
                    "Spring Shared Element MiniPlayer↔Player morphing (SharedTransitionLayout + Android 14–16 Predictive Back), WCAG artwork Dynamic Accent, swipeable track rows, 12 GPU floating 3-cover genre cards, 32-bit Sound Studio DSP, Recap Studio, LAN/JSON Sync, 4 Glance Widgets & Android Auto.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Vá triệt để lỗi kẹt khi bấm Trang chủ từ Cài đặt, loại bỏ lỗi hủy tìm kiếm khi gõ nhanh, chống chồng màn hình khi bấm chuyển tab liên tục và chặn bản lời lệch độ dài thắng bản khớp nhịp.",
                    "Fixed Settings-to-Home navigation lock, eliminated rapid-typing search cancellation flashes, stopped rapid tab-switch screen stacking, and prevented mismatched-duration lyrics from outranking exact-sync tracks.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.9.0-beta",
            tag = "v0.9.0-beta",
            date = "2026-12-31",
            titleVi = "Beta v0.9.0-beta — Lời bài hát đa nguồn, Tự bù MV & Bluetooth Sync",
            titleEn = "Beta v0.9.0-beta — Multi-Source Lyrics Engine, MV Auto-Offset & Bluetooth Sync",
            summaryVi = "Bản thử nghiệm đại tu toàn bộ bộ máy Lời bài hát đua song song đa nguồn, bù intro MV SponsorBlock, co giãn nhịp Slowed/Sped-Up, 1-Tap Anchor Sync và bù trễ tai nghe Bluetooth.",
            summaryEn = "Beta overhaul introducing the parallel multi-source lyrics race, SponsorBlock MV intro compensation, Slowed/Sped-Up time-scaling, 1-Tap Anchor Sync, and Bluetooth latency compensation.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Đua song song đa nguồn lời (YouTube Music Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube Captions json3 & Lyrics.ovh) với chấm điểm ưu tiên khớp nhịp và độ dài ≤ 2s.",
                    "Parallel multi-source lyrics race (YouTube Music Timed Lyrics, LRCLIB, NetEase YRC/LRC, YouTube json3 Captions & Lyrics.ovh) scored for exact sync and duration match.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "1-Tap Anchor Sync nhấn giữ khóa nhịp ±0.05s, bước chỉnh tinh ±0.1s/±0.5s, chế độ Tự cuộn cho lời phẳng và tự bù trễ tai nghe Bluetooth (−180ms).",
                    "Long-press 1-Tap Anchor Sync (±0.05s), fine ±0.1s/±0.5s steppers, plain-lyrics Auto-Pace scroll, and automatic Bluetooth latency compensation (−180ms).",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.8.0-beta",
            tag = "v0.8.0-beta",
            date = "2026-12-31",
            titleVi = "Beta v0.8.0-beta — Siêu mượt 120Hz, Biến hình Trình phát & Dynamic Accent",
            titleEn = "Beta v0.8.0-beta — 120Hz Performance, Player Morph & Dynamic Accent",
            summaryVi = "Bản thử nghiệm tối ưu 120Hz (0 recomposition nền động, ART Baseline Profile, Pre-resolve OPUS) cùng biến hình MiniPlayer↔Player, Dynamic Accent WCAG, vuốt dòng nhạc và nút Tim trên màn hình khóa.",
            summaryEn = "Beta 120Hz optimization (zero-recomposition ambient/waveform, ART Baseline Profile, OPUS pre-resolve) paired with Shared Element Player Morph, WCAG Dynamic Accent, swipeable rows, and lockscreen Like.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Đưa AmbientTrackBackdrop, LiquidAuroraOverlay và MiniAudioWaveform vào pha vẽ (0 recomposition/giây), tách PlaybackProgress flow, cấu hình Coil3 128 MB + Pre-resolve OPUS + ART Baseline Profile.",
                    "Moved ambient, aurora, and waveform animations to draw phase (0 recompositions/sec), decoupled PlaybackProgress, configured 128 MB Coil3 cache, OPUS pre-resolve & ART Baseline Profile.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "SharedTransitionLayout biến hình MiniPlayer↔Player, Predictive Back Android 14–16, màu nhấn thích ứng WCAG, cử chỉ vuốt dòng nhạc, Pull-to-Refresh và nút Tim trên thông báo.",
                    "SharedTransitionLayout MiniPlayer↔Player morphing, Android 14–16 Predictive Back, WCAG Dynamic Accent, track swipe gestures, Pull-to-Refresh, and lockscreen Like button.",
                ),
                ChangelogItem(
                    ChangelogCategory.FIX,
                    "Sửa lỗi kẹt khi bấm Trang chủ từ Cài đặt và sửa lỗi hủy tìm kiếm khi gõ nhanh.",
                    "Fixed Settings-to-Home navigation lock and rapid-typing search cancellation errors.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.7.0-beta",
            tag = "v0.7.0-beta",
            date = "2026-12-31",
            titleVi = "Beta v0.7.0-beta — Chọn gu lần đầu, Thẻ thể loại bay, Recap Studio & Đồng bộ LAN",
            titleEn = "Beta v0.7.0-beta — Taste Onboarding, Floating Genre Cards, Recap Studio & LAN Sync",
            summaryVi = "Bản thử nghiệm hoàn thiện Chọn gu nghe nhạc lần đầu, 12 thẻ thể loại 3 ảnh bìa bay trên GPU, chuyển trang lướt ngang, Recap Studio 1080×1920, Đồng bộ Wi-Fi LAN/JSON và nền đặc Bottom Sheet.",
            summaryEn = "Beta milestone adding first-run Taste Onboarding, 12 GPU floating 3-cover genre cards, horizontal slide page transitions, Recap Studio PNG stories, Wi-Fi LAN/JSON Sync, and opaque Bottom Sheets.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "Chọn gu 3 bước lần đầu (Nghệ sĩ thịnh hành, 12 Thể loại, 3–5 Bài hát yêu thích), Recap Studio 5 trục Sound DNA + Story PNG 1080×1920, Đồng bộ .mussy-sync.json & Wi-Fi LAN QR Portal.",
                    "3-step first-run Taste Onboarding, 5-axis Sound DNA Recap Studio with 1080×1920 Story PNG export, and .mussy-sync.json + Wi-Fi LAN QR Portal sync.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "12 thẻ thể loại 3 ảnh bìa bay đa tầng trên GPU, hiệu ứng lướt ngang toàn khung giữa các tab, vòng chỉnh độ đục/độ nhòe kính và Skeleton Loader toàn ứng dụng.",
                    "12 multi-layer GPU floating 3-cover genre cards, edge-to-edge horizontal tab glide, circular opacity/blur dials, and app-wide Skeleton loaders.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.5.0-beta",
            tag = "v0.5.0-beta",
            date = "2026-12-30",
            titleVi = "Beta v0.5.0-beta — 4 Widget Màn hình chính, Android Auto, Car Mode & Phím cứng",
            titleEn = "Beta v0.5.0-beta — 4 Home Widgets, Android Auto, Car Mode & Hardware Controls",
            summaryVi = "Đưa Mussy ra màn hình chính Android với 4 kiểu Widget Jetpack Glance, tích hợp Android Auto, giao diện Car Mode OLED nút lớn và điều khiển phím âm lượng / tự phát Bluetooth.",
            summaryEn = "Brought Mussy to the home screen with 4 Jetpack Glance widgets, Android Auto media library browsing, high-contrast OLED Car Mode, volume-key track skip, and Bluetooth Auto-Play.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.FEATURE,
                    "4 mẫu Widget màn hình chính Jetpack Glance (Poster, Cinema, Lời nhạc trực tiếp, Thanh gọn Pill), Android Auto MediaLibraryService và Chế độ Lái xe (Car Mode).",
                    "4 Jetpack Glance home widgets (Poster, Cinema, Live Lyrics, Pill), Android Auto MediaLibraryService, and always-on Car Mode.",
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
            titleVi = "Beta v0.4.0-beta — Karaoke 60fps, Tải ngoại tuyến, Nền Aurora AGSL & WebPO",
            titleEn = "Beta v0.4.0-beta — 60fps Karaoke Lyrics, Offline Downloads, AGSL Aurora & WebPO",
            summaryVi = "Hoàn thiện lời bài hát Karaoke 4 tầng nguồn, tải nhạc ngoại tuyến bằng bộ giải mã Chromium WebPO, nền động AGSL và chuyển ngôn ngữ Việt/Anh tức thì.",
            summaryEn = "Shipped 4-tier synced Karaoke lyrics, offline downloads powered by Chromium WebView BotGuard WebPO resolver, AGSL liquid aurora shader, and live instant VI/EN localization.",
            changes = listOf(
                ChangelogItem(
                    ChangelogCategory.SYSTEM,
                    "Bộ giải mã Chromium WebView BotGuard WebPO + tải ngoại tuyến nguyên tử & bộ đệm LRU giới hạn dung lượng.",
                    "Embedded Chromium WebView BotGuard WebPO resolver plus atomic offline downloads and bounded LRU stream cache.",
                ),
                ChangelogItem(
                    ChangelogCategory.UI,
                    "Nền cực quang AGSL RuntimeShader (Android 13+) và chuyển đổi ngôn ngữ Tiếng Việt / English tức thì.",
                    "AGSL RuntimeShader liquid aurora backdrop (Android 13+) and instant Vietnamese/English switching.",
                ),
            ),
        ),
        ChangelogEntry(
            version = "0.3.0-beta",
            tag = "v0.3.0-beta",
            date = "2026-12-30",
            titleVi = "Beta v0.3.0-beta — Sound Studio PCM 32-bit DSP, Dual-Deck Crossfade & SponsorBlock",
            titleEn = "Beta v0.3.0-beta — Sound Studio 32-bit PCM DSP, Dual-Deck Crossfade & SponsorBlock",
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
