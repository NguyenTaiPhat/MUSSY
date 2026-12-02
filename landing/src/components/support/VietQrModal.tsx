import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, X } from "lucide-react";
import QRCode from "qrcode";
import { MussyLogo } from "@/components/ui/MussyLogo";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { buildVietQrPayload } from "@/lib/vietqr";

const TPBANK_BIN = "970423";
const ACCOUNT_NUMBER = "10005025333";
const ACCOUNT_DISPLAY = "1000 5025 333";
const ACCOUNT_HOLDER = "NGUYEN TAI PHAT";

const QUICK_AMOUNTS = [0, 20000, 50000, 100000];

function isFinderZone(r: number, c: number, size: number): boolean {
  return (
    (r < 7 && c < 7) ||
    (r < 7 && c >= size - 7) ||
    (r >= size - 7 && c < 7)
  );
}

function isCenterLogoZone(r: number, c: number, size: number): boolean {
  const half = size / 2;
  const radius = size * 0.135;
  return Math.hypot(r + 0.5 - half, c + 0.5 - half) < radius;
}

function StyledVietQr({ payload }: { payload: string }) {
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

  const dots: Array<{ cx: number; cy: number; key: string }> = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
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
    <div className="relative mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-2xl bg-white p-2 shadow-sm">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="h-full w-full"
        role="img"
        aria-label="VietQR TPBank NGUYEN TAI PHAT"
      >
        <rect x="0" y="0" width={total} height={total} rx="2" fill="#FFFFFF" />
        {dots.map((d) => (
          <circle key={d.key} cx={d.cx} cy={d.cy} r="0.41" fill="#17171B" />
        ))}
        {finderCoords.map((pos, idx) => (
          <g key={idx}>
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
              fill={idx === 1 ? "#FF6B3D" : "#17171B"}
            />
          </g>
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="rounded-lg bg-white p-1 shadow-sm">
          <MussyLogo size={26} />
        </div>
      </div>
    </div>
  );
}

interface VietQrModalProps {
  open: boolean;
  onClose: () => void;
}

export function VietQrModal({ open, onClose }: VietQrModalProps) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ACCOUNT_NUMBER);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vietqr-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="vietqr-modal-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  {t.support.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.support.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.support.close}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-5">
              <StyledVietQr payload={payload} />
              <p className="mt-2.5 text-center text-[11px] text-[var(--text-muted)]">
                {t.support.scanHint}
              </p>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
                {t.support.amountLabel}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_AMOUNTS.map((val) => {
                  const active = amount === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(val)}
                      className={cn(
                        "font-mono-code cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {val === 0 ? t.support.anyAmount : `${val / 1000}k`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">{t.support.bankLabel}</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {t.support.bankValue}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">{t.support.holderLabel}</span>
                <span className="font-medium text-[var(--text-primary)]">{ACCOUNT_HOLDER}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
                <div>
                  <span className="block text-[10px] text-[var(--text-muted)]">
                    {t.support.accountLabel}
                  </span>
                  <span className="font-mono-code text-sm font-semibold text-[var(--text-primary)]">
                    {ACCOUNT_DISPLAY}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  {copied ? (
                    <>
                      <Check size={13} className="text-[var(--status-ready)]" />
                      <span>{t.support.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>{t.support.copy}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
