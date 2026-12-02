import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, Heart } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { cn } from "@/lib/utils/cn";
import { buildVietQrPayload } from "@/lib/utils/vietqr";
import { useTranslation } from "@/stores/language-store";

const TPBANK_BIN = "970423";
const ACCOUNT_NUMBER = "10005025333";
const ACCOUNT_DISPLAY = "1000 5025 333";
const ACCOUNT_HOLDER = "NGUYEN TAI PHAT";
const GITHUB_REPO_URL = "https://github.com/NguyenTaiPhat/MUSSY";

const QUICK_AMOUNTS = [
  { value: 0, labelVi: "Tùy ý", labelEn: "Any" },
  { value: 20000, labelVi: "20k", labelEn: "20k" },
  { value: 50000, labelVi: "50k", labelEn: "50k" },
  { value: 100000, labelVi: "100k", labelEn: "100k" },
];

function GitHubIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5C0 17.8 3.44 22.3 8.21 23.89C8.81 24 9.03 23.63 9.03 23.31C9.03 23.03 9.02 22.09 9.01 21.09C5.67 21.82 4.97 19.67 4.97 19.67C4.42 18.29 3.63 17.92 3.63 17.92C2.54 17.17 3.71 17.19 3.71 17.19C4.92 17.27 5.55 18.43 5.55 18.43C6.62 20.27 8.37 19.74 9.06 19.43C9.17 18.65 9.48 18.12 9.82 17.82C7.16 17.52 4.36 16.49 4.36 11.9C4.36 10.59 4.83 9.52 5.6 8.68C5.48 8.38 5.06 7.15 5.72 5.49C5.72 5.49 6.73 5.17 9.02 6.72C9.98 6.45 11 6.32 12.01 6.32C13.02 6.32 14.04 6.45 15 6.72C17.29 5.17 18.29 5.49 18.29 5.49C18.95 7.15 18.54 8.38 18.42 8.68C19.19 9.52 19.65 10.59 19.65 11.9C19.65 16.5 16.85 17.51 14.18 17.81C14.61 18.18 14.99 18.91 14.99 20.03C14.99 21.64 14.98 22.93 14.98 23.31C14.98 23.63 15.2 24.01 15.81 23.89C20.57 22.3 24 17.8 24 12.5C24 5.87 18.63 0.5 12 0.5Z" />
    </svg>
  );
}

function isFinderZone(r: number, c: number, size: number): boolean {
  const topLeft = r < 7 && c < 7;
  const topRight = r < 7 && c >= size - 7;
  const bottomLeft = r >= size - 7 && c < 7;
  return topLeft || topRight || bottomLeft;
}

function isCenterLogoZone(r: number, c: number, size: number): boolean {
  const half = size / 2;
  const radius = size * 0.135;
  return Math.hypot(r + 0.5 - half, c + 0.5 - half) < radius;
}

function StyledVietQrSvg({ payload }: { payload: string }) {
  const matrix = useMemo(() => {
    const qr = QRCode.create(payload, { errorCorrectionLevel: "H" });
    return { size: qr.modules.size, data: qr.modules.data };
  }, [payload]);

  const { size, data } = matrix;
  const quiet = 2;
  const total = size + quiet * 2;

  const finderCoords = [
    { x: quiet, y: quiet },
    { x: quiet + size - 7, y: quiet },
    { x: quiet, y: quiet + size - 7 },
  ];

  const dots: { cx: number; cy: number; key: string }[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderZone(r, c, size) || isCenterLogoZone(r, c, size)) continue;
      if (data[r * size + c]) {
        dots.push({
          cx: quiet + c + 0.5,
          cy: quiet + r + 0.5,
          key: `${r}-${c}`,
        });
      }
    }
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[232px] select-none">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="h-full w-full"
        role="img"
        aria-label="VietQR TPBank NGUYEN TAI PHAT"
      >
        {/* Crisp white scan surface */}
        <rect x="0" y="0" width={total} height={total} rx="2" fill="#FFFFFF" />

        {/* Stylized rounded data dots */}
        {dots.map((d) => (
          <circle key={d.key} cx={d.cx} cy={d.cy} r="0.41" fill="#17171B" />
        ))}

        {/* Custom stylized rounded finder eyes with Mussy accent core */}
        {finderCoords.map((pos, i) => (
          <g key={i}>
            <rect
              x={pos.x + 0.35}
              y={pos.y + 0.35}
              width="6.3"
              height="6.3"
              rx="1.7"
              fill="none"
              stroke="#17171B"
              strokeWidth="0.95"
            />
            <rect
              x={pos.x + 2}
              y={pos.y + 2}
              width="3"
              height="3"
              rx="0.95"
              fill={i === 1 ? "#FF6B3D" : "#17171B"}
            />
          </g>
        ))}
      </svg>

      {/* Centered Mussy App Logo Badge */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-2 border-[#FF6B3D]/35 bg-[#141416] shadow-md">
        <MussyLogo compact className="[&_svg]:h-7 [&_svg]:w-7" />
      </div>
    </div>
  );
}

export function SupportCard() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const [amount, setAmount] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  const payload = useMemo(
    () =>
      buildVietQrPayload({
        bankBin: TPBANK_BIN,
        accountNumber: ACCOUNT_NUMBER,
        amount: amount > 0 ? amount : undefined,
        description: "Ung ho Mussy",
      }),
    [amount],
  );

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(ACCOUNT_NUMBER);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleOpenGitHub = async () => {
    if (isTauriRuntime()) {
      try {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(GITHUB_REPO_URL);
        return;
      } catch {
        // fallback below
      }
    }
    window.open(GITHUB_REPO_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-5">
      {/* About Mussy Introduction Card */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
              <MussyLogo compact className="[&_svg]:h-8 [&_svg]:w-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                  Mussy
                </h2>
                <span className="rounded-full bg-[#ff6b3d]/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#ff6b3d]">
                  v1.0.0
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                {isVi
                  ? "Ứng dụng nghe nhạc Windows siêu nhẹ, tối ưu RAM & đồng bộ trực tiếp YouTube Music."
                  : "Lightweight Windows music player with live YouTube Music sync & desktop widgets."}
              </p>
            </div>
          </div>

          <div className="text-right text-[11.5px] text-[var(--text-muted)]">
            <p className="font-medium text-[var(--text-primary)]">
              {isVi ? "Tác giả: Nguyễn Tài Phát" : "Author: Nguyen Tai Phat"}
            </p>
            <p>Tauri v2 · React · Rust · Open Source</p>
          </div>
        </div>

        <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
          {isVi
            ? "Mussy được xây dựng hướng tới trải nghiệm nghe nhạc mượt mà, tối giản và tiết kiệm tài nguyên nhất trên Windows. Ứng dụng sử dụng lõi Rust kết hợp WebView2 giúp dung lượng cài đặt nhỏ gọn, tiêu thụ ít RAM khi chạy ngầm dưới khay hệ thống, đồng thời mang đến nền màu động theo ảnh bìa bài hát ở cả chế độ Sáng và Tối."
            : "Mussy is crafted for a fast, distraction-free, resource-efficient listening experience on Windows. Built with Rust and WebView2, it stays tiny on disk and light on RAM in the System Tray while delivering dynamic cover-art ambient backgrounds in both Light and Dark themes."}
        </p>

        <div className="flex flex-wrap gap-1.5">
          {(isVi
            ? [
                "Đồng bộ YouTube Music",
                "Desktop Widget 3 kiểu",
                "Mini Lyrics xuyên chuột",
                "Nền màu động theo nhạc",
                "System Tray & Phím tắt toàn cục",
                "Tự động cập nhật",
              ]
            : [
                "YouTube Music Sync",
                "3-Style Desktop Widget",
                "Click-through Mini Lyrics",
                "Dynamic Ambient Backdrop",
                "System Tray & Global Hotkeys",
                "Auto-Updater",
              ]
          ).map((feature) => (
            <span
              key={feature}
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/70 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {feature}
            </span>
          ))}
        </div>
      </section>

      {/* Support Author & Open Source Card */}
      <section className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Heart size={18} className="fill-[#ff6b3d] text-[#ff6b3d]" />
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              {isVi
                ? "Ủng hộ tác giả & Mã nguồn mở"
                : "Support the Author & Open Source"}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {isVi
                ? "Mussy hoàn toàn miễn phí & mã nguồn mở. Tiếp sức tác giả duy trì và phát triển thêm tính năng mới!"
                : "Mussy is free and open-source. Support the author to keep building new features!"}
            </p>
          </div>
        </div>

        {/* GitHub Open Source Button */}
        <button
          type="button"
          onClick={() => void handleOpenGitHub()}
          className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--accent)]"
        >
          <GitHubIcon size={15} />
          <span>{isVi ? "Mã nguồn mở (GitHub)" : "Open Source (GitHub)"}</span>
          <ExternalLink size={12} className="opacity-65" />
        </button>
      </div>

      {/* Custom Mussy VietQR Studio Card */}
      <div className="grid gap-5 md:grid-cols-[290px_1fr] md:items-center">
        {/* Stylized QR Poster Card */}
        <div className="overflow-hidden rounded-[20px] border border-[#ff6b3d]/25 bg-white text-[#141417] shadow-lg">
          {/* Sleek Mussy Coral-Dark Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-[#17171c] via-[#1f1c20] to-[#2a1d19] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <MussyLogo compact className="[&_svg]:h-7 [&_svg]:w-7" />
              <div className="leading-tight">
                <p className="text-[13.5px] font-bold tracking-tight">MUSSY</p>
                <p className="text-[10px] text-white/65">
                  TPBank · VietQR 24/7
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#ff6b3d] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">
              DONATE
            </span>
          </div>

          {/* QR Code Stage */}
          <div className="bg-white px-4 pt-4 pb-3">
            <StyledVietQrSvg payload={payload} />
          </div>

          {/* Clean Footer */}
          <div className="border-t border-black/8 bg-[#fafafa] px-4 py-3 text-center">
            <p className="text-[13px] font-bold tracking-wide text-[#141417]">
              {ACCOUNT_HOLDER}
            </p>
            <p className="mt-0.5 font-mono text-[12px] font-semibold text-[#d94d21]">
              TPBank · {ACCOUNT_DISPLAY}
            </p>
            <p className="mt-1 text-[10.5px] text-black/50">
              {isVi
                ? "Quét mã VietQR để tiếp sức duy trì Mussy miễn phí"
                : "Scan VietQR to support Mussy development"}
            </p>
          </div>
        </div>

        {/* Right Side: Quick Amount Selector + Account Info + Copy */}
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-[var(--text-secondary)]">
              {isVi ? "Chọn nhanh mức ủng hộ (QR tự đổi):" : "Quick amount (QR updates live):"}
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setAmount(item.value)}
                  className={cn(
                    "cursor-pointer rounded-[10px] border px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                    amount === item.value
                      ? "border-[#ff6b3d] bg-[#ff6b3d]/15 text-[#ff6b3d]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {isVi ? item.labelVi : item.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]/40 p-3.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">
                {isVi ? "Ngân hàng" : "Bank"}
              </span>
              <span className="font-semibold text-[var(--text-primary)]">
                TPBank (Tiên Phong Bank)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">
                {isVi ? "Chủ tài khoản" : "Account holder"}
              </span>
              <span className="font-semibold text-[var(--text-primary)]">
                {ACCOUNT_HOLDER}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">
                {isVi ? "Số tài khoản" : "Account number"}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyAccount()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--bg-card)] px-2 py-1 font-mono text-[12px] font-semibold text-[var(--accent)] transition-colors hover:opacity-85"
                title={isVi ? "Sao chép số tài khoản" : "Copy account number"}
              >
                <span>{ACCOUNT_DISPLAY}</span>
                {copied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
          </div>

          <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">
            {isVi
              ? "Mọi đóng góp đều giúp tác giả có thêm động lực tối ưu hiệu năng, cập nhật tính năng mới và giữ Mussy không quảng cáo."
              : "Every contribution helps maintain performance, add new features, and keep Mussy ad-free."}
          </p>
        </div>
      </div>
      </section>
    </div>
  );
}
