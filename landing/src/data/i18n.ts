import {
  ANDROID_LATEST_RELEASE,
  CURATED_RELEASES,
} from "@/data/releases-fallback";

export type Language = "vi" | "en";

const DESKTOP_VER_TAG = CURATED_RELEASES[0]?.tag ?? "v1.0.37";
const ANDROID_VER_TAG = ANDROID_LATEST_RELEASE.tag;
const ANDROID_APK_FILE = ANDROID_LATEST_RELEASE.asset.name;

export const COPY = {
  vi: {
    nav: {
      overview: "Giới thiệu",
      experience: "Giao diện",
      download: "Tải về",
      installGuide: "Cài đặt",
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
        `Toàn bộ ảnh demo dưới đây được chụp trực tiếp từ Mussy Desktop ${DESKTOP_VER_TAG} (Windows) và Mussy Android ${ANDROID_VER_TAG} trên máy thật — đồng nhất phong cách kính mờ và nền động theo ảnh bìa.`,
      authenticNote: `Ảnh chụp trực tiếp từ Mussy Desktop ${DESKTOP_VER_TAG} (1280×820)`,
      authenticMobileNote: `Ảnh chụp trực tiếp từ Mussy Android ${ANDROID_VER_TAG} trên máy thật`,
      platformDesktop: "Máy tính",
      platformMobile: "Điện thoại",
      mobilePeekBadge: `Android ${ANDROID_VER_TAG} · Xem demo điện thoại`,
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
        badge: `Chính thức · Native Android APK ${ANDROID_VER_TAG}`,
        title: "Mussy cho Android — Mussy Connect 6 số, Tìm kiếm thông minh & Siêu mượt 120Hz",
        description:
          "Xây dựng hoàn toàn bằng Kotlin, Jetpack Compose & Media3: trang Nghệ sĩ tải nhẹ 8 bài + bấm thẳng nghệ sĩ ft., Mussy Connect ghép đôi PIN 6 số/QR phát tiếp nhạc 2 chiều với PC, màn hình Tìm kiếm giàu nội dung, phát nhạc ~0.3s không còn Source error và tự cập nhật OTA 1 chạm.",
        bullets: [
          "Trang Nghệ sĩ gọn nhẹ (8 bài + Tải thêm) & chạm trực tiếp nghệ sĩ ft. trên bài hát mở ngay trang nghệ sĩ kết hợp",
          "Mussy Connect kết nối siêu nhanh với PC (nhập mã PIN 6 số hoặc quét QR ngay trong app) & phát tiếp nhạc tức thời 2 chiều",
          "Trang Tìm kiếm khám phá mới: gợi ý trực tiếp YouTube Music, xu hướng 1 chạm, nghe lại gần đây & 12 thẻ thể loại ảnh bay",
          "Phát nhạc tức thì (~0.3s) không còn Source error, cập nhật OTA 1 chạm (SHA-256), lời đa nguồn & Sound Studio DSP 32-bit",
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
        guideLink: "Hướng dẫn cài đặt",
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
          `Bản ${ANDROID_VER_TAG} viết bằng Jetpack Compose & Media3: trang Nghệ sĩ tải gọn (Tải thêm) & bấm thẳng nghệ sĩ ft., Mussy Connect PIN 6 số/QR phát tiếp nhạc 2 chiều với PC, Tìm kiếm thông minh, phát nhạc ~0.3s và cập nhật OTA 1 chạm.`,
        downloadCta: "Tải trực tiếp (.APK)",
        downloadingCta: "Đang tải tệp APK...",
        sourceCta: "Xem mã nguồn Android",
        guideLink: "Hướng dẫn cài APK",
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
        apkStep1: `Mở tệp ${ANDROID_APK_FILE} vừa tải trong thanh thông báo hoặc Trình quản lý tệp trên điện thoại.`,
        apkStep2:
          "Nếu Android hỏi quyền cài ứng dụng không xác định, bật \"Cho phép từ nguồn này\" rồi bấm Cài đặt.",
        fallbackLink: "Tải lại hoặc mở trang GitHub Release",
        fullGuideLink: "Xem hướng dẫn chi tiết",
        close: "Đóng thông báo",
      },
    },
    installGuide: {
      headingLead: "Hướng dẫn cài đặt",
      headingAccent: "cho cả 2 thiết bị.",
      subtitle:
        "Hoàn tất trong chưa tới 1 phút trên Windows 10/11 và Android 8.0+. Bao gồm cách xử lý cảnh báo bảo mật cho phần mềm mã nguồn mở và ghép đôi PC ↔ Điện thoại bằng Mussy Connect.",
      tablistLabel: "Chọn thiết bị cần hướng dẫn cài đặt",
      tabs: {
        windows: {
          label: "Windows 10 / 11",
          meta: "PC · .exe / .msi",
        },
        android: {
          label: "Android (APK)",
          meta: "Điện thoại · Android 8.0+",
        },
      },
      windows: {
        summaryTitle: "Mussy cho Windows",
        summaryNote: "Bộ cài NSIS (.exe) cài trực tiếp cho người dùng hiện tại, không cần quyền Administrator và tự động cập nhật về sau.",
        downloadCta: "Tải bộ cài Windows (.exe)",
        specs: [
          { label: "Hệ điều hành", value: "Windows 10 / 11 (64-bit)" },
          { label: "Định dạng", value: ".exe (NSIS) · .msi" },
          { label: "Quyền cài đặt", value: "Không cần Admin (.exe)" },
          { label: "Cập nhật", value: "Tự động ký số trong app" },
        ],
        steps: [
          {
            number: "01",
            title: "Tải bộ cài .exe (khuyên dùng) hoặc .msi",
            description:
              "Bấm tải trực tiếp tệp .exe (NSIS) ở mục Tải về hoặc nút bên cạnh. Gói .exe nhẹ, cài cho tài khoản hiện tại và không yêu cầu quyền quản trị; gói .msi phù hợp khi bạn cần cài chuẩn Windows Installer cho nhiều tài khoản.",
            cueLabel: "Khuyên dùng cho hầu hết máy",
            cuePath: ["Tải .exe (NSIS)", "Mở tệp vừa tải"],
          },
          {
            number: "02",
            title: "Vượt qua màn hình Windows SmartScreen (nếu xuất hiện)",
            description:
              "Vì Mussy là dự án mã nguồn mở độc lập phát hành miễn phí (không dùng chứng chỉ ký số thương mại EV), Windows Defender SmartScreen có thể hiện thông báo \"Windows protected your PC\" ở lần chạy đầu tiên.",
            cueLabel: "Thao tác trên hộp thoại SmartScreen",
            cuePath: ["More info (Thông tin thêm)", "Run anyway (Vẫn chạy)"],
          },
          {
            number: "03",
            title: "Chạy trình cài đặt & WebView2 tự động",
            description:
              "Chọn ngôn ngữ Tiếng Việt hoặc English rồi bấm Tiếp tục (Next) để hoàn tất trong vài giây. Windows 11 đã tích hợp sẵn WebView2; riêng Windows 10 sẽ tự động tải thành phần WebView2 đi kèm nếu máy chưa có.",
            cueLabel: "Trình cài đặt NSIS",
            cuePath: ["Chọn Tiếng Việt / English", "Cài đặt", "Hoàn tất"],
          },
          {
            number: "04",
            title: "Mở Mussy, đồng bộ YouTube Music & tự cập nhật",
            description:
              "Bạn có thể tìm và nghe nhạc ngay không cần đăng nhập, hoặc kết nối tài khoản Google trong Cài đặt để đồng bộ Bài hát đã thích, Playlist và Lịch sử nghe 2 chiều. Mọi bản phát hành mới đều tự hiện banner cập nhật ký số 1 chạm ngay trong ứng dụng.",
            cueLabel: "Thiết lập nhanh sau khi cài",
            cuePath: ["Cài đặt", "Tài khoản YouTube Music", "Sẵn sàng nghe nhạc"],
          },
        ],
        troubleshootTitle: "Xử lý nhanh sự cố thường gặp (Windows)",
        faqs: [
          {
            question: "Windows Defender hoặc trình duyệt cảnh báo tệp .exe không phổ biến?",
            answer:
              "Đây là cảnh báo uy tín mặc định với phần mềm mã nguồn mở phát hành mới. Hãy đảm bảo bạn tải trực tiếp từ trang này hoặc GitHub Releases chính chủ (github.com/NguyenTaiPhat/MUSSY/releases), sau đó chọn Giữ lại (Keep) trên trình duyệt và More info → Run anyway ở SmartScreen.",
          },
          {
            question: "Cửa sổ trắng hoặc báo thiếu WebView2 trên Windows 10?",
            answer:
              "Bộ cài Mussy đã nhúng sẵn trình tải WebView2 Bootstrapper. Nếu mạng bị gián đoạn khi cài, hãy cài thủ công Microsoft Edge WebView2 Runtime (Evergreen Standalone) từ trang chủ Microsoft rồi mở lại Mussy.",
          },
          {
            question: "Bấm nút đóng (X) nhưng nhạc vẫn tiếp tục phát?",
            answer:
              "Mặc định Mussy thu gọn xuống khay hệ thống (System Tray) góc phải Taskbar để phát nhạc nền và giải phóng RAM tối đa. Bạn có thể bấm chuột phải vào biểu tượng Mussy để Thoát hẳn hoặc đổi hành vi nút đóng trong Cài đặt.",
          },
        ],
      },
      android: {
        summaryTitle: "Mussy cho Android",
        summaryNote: "Tệp APK độc lập đã ký số (4.5 MB), hỗ trợ Android 8.0 đến Android 15 và tự cập nhật OTA 1 chạm kèm xác thực SHA-256.",
        downloadCta: "Tải ngay Android APK",
        qrTitle: "Quét QR để tải thẳng về điện thoại",
        qrHint: "Đang xem trên máy tính? Mở Camera điện thoại quét mã để tải tệp APK trực tiếp.",
        shaLabel: "Mã xác thực SHA-256",
        copySha: "Sao chép",
        copiedSha: "Đã chép",
        specs: [
          { label: "Phiên bản Android", value: "Android 8.0+ (API 26–35)" },
          { label: "Gói ứng dụng", value: "com.nguyentaiphat.mussy" },
          { label: "Dung lượng APK", value: "4.5 MB · Đã ký số" },
          { label: "Cập nhật", value: "OTA 1 chạm + SHA-256" },
        ],
        steps: [
          {
            number: "01",
            title: "Tải tệp Mussy APK về điện thoại Android",
            description:
              "Bấm nút Tải trực tiếp (.APK) nếu bạn đang mở trang này trên điện thoại, hoặc quét mã QR ở khung bên cạnh bằng Camera nếu bạn đang xem trên máy tính. Trình duyệt có thể hiện \"Tệp có thể gây hại\" với mọi file .apk — chọn Vẫn tải xuống (Download anyway).",
            cueLabel: "Xác nhận trên trình duyệt di động",
            cuePath: ["Tải .APK", "Vẫn tải xuống", "Mở tệp"],
          },
          {
            number: "02",
            title: "Cấp quyền \"Cho phép từ nguồn này\" để cài APK",
            description:
              `Chạm vào tệp ${ANDROID_APK_FILE} trong thanh thông báo hoặc ứng dụng Tệp (Files). Khi Android yêu cầu quyền cài ứng dụng ngoài CH Play, chọn Cài đặt (Settings), bật công tắc Cho phép từ nguồn này rồi quay lại bấm Cài đặt (Install).`,
            cueLabel: "Quyền cài đặt chuẩn của Android",
            cuePath: ["Cài đặt", "Cho phép từ nguồn này", "Cài đặt (Install)"],
          },
          {
            number: "03",
            title: "Bỏ qua cảnh báo Google Play Protect (nếu có)",
            description:
              "Do Mussy phân phối độc lập không qua Google Play Store, Google Play Protect có thể đề nghị quét hoặc hiện cảnh báo \"Ứng dụng không xác định\". Chọn Thông tin chi tiết (More details) → Vẫn cài đặt (Install anyway). Bạn cũng có thể đối chiếu mã SHA-256 bên cạnh để yên tâm tuyệt đối.",
            cueLabel: "Hộp thoại Google Play Protect",
            cuePath: ["Thông tin chi tiết", "Vẫn cài đặt"],
          },
          {
            number: "04",
            title: "Chọn gu âm nhạc, cấp quyền thông báo & OTA 1 chạm",
            description:
              "Ở lần mở đầu tiên, chọn nhanh vài nghệ sĩ/thể loại bạn thích (hoặc bỏ qua) và cấp quyền Thông báo (Android 13+) để điều khiển nhạc ngoài màn hình khóa. Từ các bản sau, Mussy tự thông báo và cập nhật OTA 1 chạm ngay trong ứng dụng.",
            cueLabel: "Sẵn sàng sử dụng",
            cuePath: ["Cho phép Thông báo", "Đăng nhập YouTube Music (tùy chọn)"],
          },
        ],
        troubleshootTitle: "Xử lý nhanh sự cố thường gặp (Android)",
        faqs: [
          {
            question: "Báo \"Ứng dụng chưa được cài đặt\" (App not installed)?",
            answer:
              `Trường hợp này thường xảy ra nếu trước đó bạn từng cài bản thử nghiệm Debug/Beta ký bằng khóa cũ hoặc bộ nhớ trống quá thấp. Hãy gỡ bản Mussy cũ đi trước rồi cài lại tệp Release chính thức ${ANDROID_VER_TAG} (các bản Release về sau cập nhật đè mượt không mất dữ liệu).`,
          },
          {
            question: "Không mở được tệp hoặc báo \"Sự cố khi phân tích cú pháp gói\"?",
            answer:
              "Kiểm tra thiết bị đang chạy Android 8.0 trở lên. Nếu tệp tải bị ngắt mạng giữa chừng (nhỏ hơn 4.5 MB), hãy xóa tệp cũ và tải lại đầy đủ hoặc kiểm tra mã SHA-256 bên trên.",
          },
          {
            question: "Nhạc bị tắt sau vài phút khóa màn hình trên Xiaomi, Oppo, Vivo, Samsung?",
            answer:
              "Một số hãng bật chế độ tiết kiệm pin mạnh cho ứng dụng cài ngoài CH Play. Vào Cài đặt điện thoại → Ứng dụng → Mussy → Pin và chọn Không hạn chế (Unrestricted) để trình phát nền Media3 chạy ổn định liên tục.",
          },
        ],
      },
      connect: {
        title: "Cài xong cả 2 thiết bị? Kết nối tức thì với Mussy Connect",
        description:
          "Ghép đôi Mussy Desktop (v1.0.36+) và Mussy Android (v1.0.2+) trên cùng mạng Wi-Fi để phát tiếp bài đang nghe đúng từng giây và chuyển loa 1 chạm.",
        steps: [
          {
            step: "1",
            title: "Cùng một mạng Wi-Fi",
            detail: "Kết nối máy tính Windows và điện thoại Android vào chung mạng Wi-Fi nội bộ (tự tìm qua UDP 45679, không cần gõ địa chỉ IP).",
          },
          {
            step: "2",
            title: "Mở Mussy Connect trên cả 2 máy",
            detail: "Bấm biểu tượng Mussy Connect trên thanh tiêu đề của Windows hoặc thanh trên cùng Trang chủ trên Android.",
          },
          {
            step: "3",
            title: "Nhập PIN 6 số hoặc quét QR",
            detail: "Nhập mã PIN 6 số hiện trên thiết bị kia hoặc mở Camera quét QR tích hợp sẵn trong Mussy Android để ghép đôi tức thì.",
          },
        ],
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
          title: `Android APK chính thức (${ANDROID_VER_TAG}) & Mussy Connect 2 chiều`,
          status: "Đã phát hành",
          tone: "ready" as const,
          detail:
            `Bản ${ANDROID_VER_TAG} tối ưu trang Nghệ sĩ tải nhẹ (Tải thêm) & bấm thẳng nghệ sĩ ft., kết hợp Mussy Connect (PIN 6 số/QR + phát tiếp 2 chiều với Desktop ${DESKTOP_VER_TAG}), trang Tìm kiếm mới & cập nhật OTA 1 chạm.`,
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
      installGuide: "Install",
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
        `Every preview below is captured straight from Mussy Desktop ${DESKTOP_VER_TAG} on Windows and Mussy Android ${ANDROID_VER_TAG} on a real device — unified frosted glass and artwork-reactive ambient motion.`,
      authenticNote: `Real capture directly from Mussy Desktop ${DESKTOP_VER_TAG} (1280×820)`,
      authenticMobileNote: `Real capture directly from Mussy Android ${ANDROID_VER_TAG} on physical hardware`,
      platformDesktop: "Desktop",
      platformMobile: "Mobile",
      mobilePeekBadge: `Android ${ANDROID_VER_TAG} · View mobile demo`,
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
        badge: `Official · Native Android APK ${ANDROID_VER_TAG}`,
        title: "Mussy for Android — Mussy Connect Handoff, Smart Search & Silky 120Hz",
        description:
          "Built natively in Kotlin, Jetpack Compose & Media3: lightweight Artist pagination + tappable ft. guest artists, Mussy Connect zero-IP 6-digit PIN & QR handoff with PC, redesigned Search Hub, ~0.3s zero-Source-error playback, and 1-tap OTA updates.",
        bullets: [
          "Lighter Artist pages (8 upfront + Load more) & directly tappable ft. featured artists across songs and menus",
          "Mussy Connect instant PC pairing (6-digit PIN or built-in Camera2 QR scanner) & real-time two-way playback handoff",
          "Redesigned Search Hub: live YouTube Music autocomplete pills, trending keywords, Jump Back In & 12 floating genre cards",
          "Instant ~0.3s playback with silent mid-stream recovery, 1-tap SHA-256 OTA updates & 32-bit Sound Studio DSP",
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
        guideLink: "Install guide",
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
          `${ANDROID_VER_TAG} native Android app built with Jetpack Compose & Media3: lightweight Artist pagination & clickable ft. artists, Mussy Connect 6-digit PIN/QR handoff with PC, smart Search Hub, ~0.3s playback & 1-tap OTA updates.`,
        downloadCta: "Download directly (.APK)",
        downloadingCta: "Starting APK download...",
        sourceCta: "Browse Android source",
        guideLink: "APK install guide",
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
        apkStep1: `Open ${ANDROID_APK_FILE} from your Android notification bar or Files app.`,
        apkStep2:
          "If Android asks for install permission, enable \"Allow from this source\" and tap Install.",
        fallbackLink: "Retry or open GitHub Release page",
        fullGuideLink: "View full install guide",
        close: "Dismiss notification",
      },
    },
    installGuide: {
      headingLead: "Installation guide",
      headingAccent: "for both devices.",
      subtitle:
        "Get up and running in under a minute on Windows 10/11 and Android 8.0+. Step-by-step setup, open-source OS security prompts, and instant PC ↔ Phone pairing with Mussy Connect.",
      tablistLabel: "Choose device installation guide",
      tabs: {
        windows: {
          label: "Windows 10 / 11",
          meta: "Desktop · .exe / .msi",
        },
        android: {
          label: "Android (APK)",
          meta: "Phone · Android 8.0+",
        },
      },
      windows: {
        summaryTitle: "Mussy for Windows",
        summaryNote: "The NSIS (.exe) installer sets up per-user with no Administrator prompt required and receives signed in-app auto-updates.",
        downloadCta: "Download Windows (.exe)",
        specs: [
          { label: "Operating system", value: "Windows 10 / 11 (64-bit)" },
          { label: "Installers", value: ".exe (NSIS) · .msi" },
          { label: "Privileges", value: "No Admin needed (.exe)" },
          { label: "Updates", value: "Signed in-app updater" },
        ],
        steps: [
          {
            number: "01",
            title: "Download the .exe (recommended) or .msi installer",
            description:
              "Grab the .exe (NSIS) installer from Download above or the button alongside. It installs cleanly for your current Windows account with zero UAC elevation; choose .msi if you prefer standard Windows Installer packaging.",
            cueLabel: "Recommended for most PCs",
            cuePath: ["Download .exe (NSIS)", "Open installer"],
          },
          {
            number: "02",
            title: "Allow through Windows SmartScreen (if prompted)",
            description:
              "Because Mussy is an independent free open-source project without a paid commercial EV certificate, Windows Defender SmartScreen may display \"Windows protected your PC\" on the first launch.",
            cueLabel: "Inside the SmartScreen prompt",
            cuePath: ["More info", "Run anyway"],
          },
          {
            number: "03",
            title: "Complete the wizard & automatic WebView2 check",
            description:
              "Pick English or Vietnamese and click Next — installation finishes in seconds. Windows 11 includes WebView2 out of the box; on Windows 10, the bundled bootstrapper installs WebView2 automatically if needed.",
            cueLabel: "NSIS Setup",
            cuePath: ["Choose English / Vietnamese", "Install", "Finish"],
          },
          {
            number: "04",
            title: "Launch Mussy, sync YouTube Music & stay updated",
            description:
              "Start listening immediately with no account required, or sign in to YouTube Music inside Settings for two-way Likes, Playlists, and history sync. Future releases appear as a signed 1-click update banner inside Mussy.",
            cueLabel: "First-run setup",
            cuePath: ["Settings", "YouTube Music Account", "Ready to listen"],
          },
        ],
        troubleshootTitle: "Common troubleshooting (Windows)",
        faqs: [
          {
            question: "Browser or Windows Defender flags the .exe as uncommon?",
            answer:
              "This is standard reputation warning behavior for freshly released open-source binaries. Confirm your download comes from this site or official GitHub Releases (github.com/NguyenTaiPhat/MUSSY/releases), choose Keep in your browser, then click More info → Run anyway on SmartScreen.",
          },
          {
            question: "Blank window or missing WebView2 error on Windows 10?",
            answer:
              "The Mussy installer embeds the WebView2 bootstrapper. If your connection dropped during setup, install Microsoft Edge WebView2 Runtime (Evergreen Standalone) from Microsoft and relaunch Mussy.",
          },
          {
            question: "Music keeps playing after clicking the close (X) button?",
            answer:
              "By default, Mussy minimizes to the Windows System Tray to keep playback uninterrupted while cutting RAM usage. Right-click the Mussy tray icon to quit completely, or adjust close behavior inside Settings.",
          },
        ],
      },
      android: {
        summaryTitle: "Mussy for Android",
        summaryNote: "Signed standalone APK (4.5 MB) targeting Android 8.0 through Android 15 with 1-tap SHA-256 verified OTA updates.",
        downloadCta: "Download Android APK",
        qrTitle: "Scan QR to download straight to your phone",
        qrHint: "Browsing on desktop? Point your phone camera here to download the APK directly.",
        shaLabel: "SHA-256 checksum",
        copySha: "Copy",
        copiedSha: "Copied",
        specs: [
          { label: "Android version", value: "Android 8.0+ (API 26–35)" },
          { label: "Package ID", value: "com.nguyentaiphat.mussy" },
          { label: "APK size", value: "4.5 MB · Signed release" },
          { label: "Updates", value: "1-tap OTA + SHA-256" },
        ],
        steps: [
          {
            number: "01",
            title: "Download the Mussy APK onto your Android phone",
            description:
              "Tap Download directly (.APK) on your phone, or scan the QR code alongside using your camera if you are viewing on PC. Mobile browsers show a generic \"File might be harmful\" banner for every APK — tap Download anyway.",
            cueLabel: "Mobile browser confirmation",
            cuePath: ["Download .APK", "Download anyway", "Open file"],
          },
          {
            number: "02",
            title: "Enable \"Allow from this source\" for APK install",
            description:
              `Tap ${ANDROID_APK_FILE} in your notification shade or Files app. When Android prompts for unknown app permissions, tap Settings, toggle on Allow from this source, then return and tap Install.`,
            cueLabel: "Standard Android sideload step",
            cuePath: ["Settings", "Allow from this source", "Install"],
          },
          {
            number: "03",
            title: "Approve Google Play Protect prompt (if shown)",
            description:
              "Because Mussy ships directly outside the Play Store, Google Play Protect may ask to scan or display an unrecognized-app dialog. Tap More details → Install anyway. You can also verify the SHA-256 checksum alongside.",
            cueLabel: "Google Play Protect dialog",
            cuePath: ["More details", "Install anyway"],
          },
          {
            number: "04",
            title: "Pick your taste, allow notifications & 1-tap OTA",
            description:
              "On first launch, optionally pick favorite artists and genres, and grant Notifications (Android 13+) for lockscreen playback controls and release alerts. Every future release installs via 1-tap SHA-256 verified OTA inside the app.",
            cueLabel: "Ready to play",
            cuePath: ["Allow Notifications", "Sign in to YouTube Music (optional)"],
          },
        ],
        troubleshootTitle: "Common troubleshooting (Android)",
        faqs: [
          {
            question: "Seeing \"App not installed\" when installing the APK?",
            answer:
              `This usually happens if an older Debug/Beta build signed with a different key is installed, or storage is nearly full. Uninstall the older build first, then install official release ${ANDROID_VER_TAG} (future official releases upgrade in place without losing data).`,
          },
          {
            question: "\"There was a problem parsing the package\" error?",
            answer:
              "Verify your device runs Android 8.0 (API 26) or newer. If the download stopped early (smaller than 4.5 MB), delete the partial file, download again, and verify against the SHA-256 checksum above.",
          },
          {
            question: "Playback stops after locking the screen on Xiaomi, Oppo, Vivo, or Samsung?",
            answer:
              "Aggressive OEM battery savers often kill sideloaded media services. Go to Phone Settings → Apps → Mussy → Battery and choose Unrestricted so Media3 background playback stays uninterrupted.",
          },
        ],
      },
      connect: {
        title: "Installed on both devices? Pair instantly with Mussy Connect",
        description:
          "Link Mussy Desktop (v1.0.36+) and Mussy Android (v1.0.2+) on the same Wi-Fi network for real-time millisecond playback handoff and 1-tap speaker switching.",
        steps: [
          {
            step: "1",
            title: "Same Wi-Fi network",
            detail: "Connect your Windows PC and Android phone to the same local Wi-Fi (auto-discovered via UDP 45679, zero IP typing).",
          },
          {
            step: "2",
            title: "Open Mussy Connect on both",
            detail: "Tap the Mussy Connect icon in the Windows TitleBar or on the Android Home header.",
          },
          {
            step: "3",
            title: "Enter 6-digit PIN or scan QR",
            detail: "Type the 6-digit PIN shown on the other device or scan its QR directly inside Mussy Android to pair instantly.",
          },
        ],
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
          title: `Official Android APK (${ANDROID_VER_TAG}) & Mussy Connect Handoff`,
          status: "Shipped",
          tone: "ready" as const,
          detail:
            `${ANDROID_VER_TAG} native APK with lightweight Artist pagination & tappable ft. artists, Mussy Connect (zero-IP 6-digit PIN, QR scanner & live handoff with Desktop ${DESKTOP_VER_TAG}), smart Search Hub & 1-tap OTA updates.`,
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
