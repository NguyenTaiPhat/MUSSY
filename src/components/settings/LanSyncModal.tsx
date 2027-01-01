import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Check,
  Copy,
  RefreshCw,
  Square,
  Wifi,
  X,
} from "lucide-react";
import {
  isTauriRuntime,
  pullFromLanPeer,
  pushToLanPeer,
  startLanSyncServer,
  stopLanSyncServer,
  updateLanSyncSnapshot,
  type LanSyncServerStatus,
} from "@/lib/desktop/tauri-bridge";
import {
  exportMussySyncBundleJson,
  importMussySyncBundleJson,
  type SyncImportReport,
} from "@/lib/sync/mussy-sync-bundle";
import { cn } from "@/lib/utils/cn";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import { useTranslation } from "@/stores/language-store";

function isFinderZone(r: number, c: number, size: number): boolean {
  const topLeft = r < 7 && c < 7;
  const topRight = r < 7 && c >= size - 7;
  const bottomLeft = r >= size - 7 && c < 7;
  return topLeft || topRight || bottomLeft;
}

function LanQrSvg({ payload }: { payload: string }) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
      return { size: qr.modules.size, data: qr.modules.data };
    } catch {
      return null;
    }
  }, [payload]);

  if (!matrix) return null;

  const { size, data } = matrix;
  const quiet = 2;
  const total = size + quiet * 2;
  const finderCoords = [
    { x: quiet, y: quiet },
    { x: quiet + size - 7, y: quiet },
    { x: quiet, y: quiet + size - 7 },
  ];

  const dots: Array<{ cx: number; cy: number; key: string }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderZone(r, c, size)) continue;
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
    <div className="aspect-square w-[164px] shrink-0 overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-white p-1.5 shadow-sm select-none">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="h-full w-full"
        role="img"
        aria-label="Mussy Wi-Fi LAN Sync QR Code"
      >
        <rect x="0" y="0" width={total} height={total} rx="2" fill="#FFFFFF" />
        {dots.map((d) => (
          <circle key={d.key} cx={d.cx} cy={d.cy} r="0.41" fill="#17171B" />
        ))}
        {finderCoords.map((pos, i) => (
          <g key={i}>
            <rect
              x={pos.x + 0.35}
              y={pos.y + 0.35}
              width="6.3"
              height="6.3"
              rx="1.6"
              fill="none"
              stroke="#17171B"
              strokeWidth="0.95"
            />
            <rect
              x={pos.x + 2}
              y={pos.y + 2}
              width="3"
              height="3"
              rx="0.9"
              fill={i === 1 ? "#FF6B3D" : "#17171B"}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export interface LanSyncModalProps {
  open: boolean;
  status: LanSyncServerStatus;
  onStatusChange: (next: LanSyncServerStatus) => void;
  onClose: () => void;
}

export function LanSyncModal({
  open,
  status,
  onStatusChange,
  onClose,
}: LanSyncModalProps) {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const toastCtx = useOptionalToast();

  const [serverBusy, setServerBusy] = useState(false);
  const [peerBusy, setPeerBusy] = useState(false);
  const [peerAddress, setPeerAddress] = useState("");
  const [peerPin, setPeerPin] = useState("");
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const isDesktopRuntime = isTauriRuntime();

  const handleAddressChange = (raw: string) => {
    setPeerAddress(raw);
    const tokenMatch = raw.match(/[?&]token=(\d{4,8})/i);
    if (tokenMatch?.[1]) {
      setPeerPin(tokenMatch[1]);
    }
  };

  const handleStartServer = async () => {
    setFeedback(null);
    setServerBusy(true);
    try {
      const json = exportMussySyncBundleJson();
      const started = await startLanSyncServer(json);
      onStatusChange(started);
      toastCtx?.toast({
        title: isVi
          ? `Đã mở cổng LAN (${started.localIp}:${started.port})`
          : `LAN sync active (${started.localIp}:${started.port})`,
        tone: "positive",
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? "Không mở được máy chủ LAN"
            : "Failed to start LAN server";
      setFeedback({ tone: "negative", text: msg });
    } finally {
      setServerBusy(false);
    }
  };

  const handleStopServer = async () => {
    setServerBusy(true);
    try {
      await stopLanSyncServer();
      onStatusChange({
        running: false,
        localIp: "",
        port: 0,
        pin: "",
        shareUrl: "",
        syncEndpointUrl: "",
        lastEventMessage: null,
      });
    } finally {
      setServerBusy(false);
    }
  };

  const handleRefreshSnapshot = async () => {
    if (!status.running) return;
    await updateLanSyncSnapshot(exportMussySyncBundleJson());
    toastCtx?.toast({
      title: isVi
        ? "Đã làm mới gói dữ liệu LAN mới nhất"
        : "Refreshed live LAN sync snapshot",
      tone: "positive",
    });
  };

  const handleCopyUrl = async () => {
    if (!status.shareUrl) return;
    try {
      await navigator.clipboard.writeText(status.shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const formatReportText = (report: SyncImportReport, prefixVi: string, prefixEn: string) =>
    isVi
      ? `${prefixVi}: +${report.likedImported} thích · ${report.playlistsImported} playlist · +${report.albumsImported} album`
      : `${prefixEn}: +${report.likedImported} liked · ${report.playlistsImported} playlists · +${report.albumsImported} albums`;

  const handlePull = async () => {
    if (!peerAddress.trim()) return;
    setFeedback(null);
    setPeerBusy(true);
    try {
      const rawJson = await pullFromLanPeer(peerAddress.trim(), peerPin.trim());
      const report = importMussySyncBundleJson(rawJson);
      if (status.running) {
        await updateLanSyncSnapshot(exportMussySyncBundleJson());
      }
      const msg = formatReportText(report, "Đã nhận & gộp từ thiết bị", "Pulled & merged");
      setFeedback({ tone: "positive", text: msg });
      toastCtx?.toast({ title: msg, tone: "positive" });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? "Không kết nối được thiết bị LAN"
            : "Unable to connect to LAN peer";
      setFeedback({ tone: "negative", text: msg });
    } finally {
      setPeerBusy(false);
    }
  };

  const handlePush = async () => {
    if (!peerAddress.trim()) return;
    setFeedback(null);
    setPeerBusy(true);
    try {
      const payload = exportMussySyncBundleJson();
      const resp = await pushToLanPeer(peerAddress.trim(), peerPin.trim(), payload);
      let importedCount = 0;
      try {
        const parsed = JSON.parse(resp) as { imported?: number };
        importedCount = parsed.imported ?? 0;
      } catch {
        // ignore non-json summary
      }
      const msg = isVi
        ? `Đã gửi thành công${importedCount > 0 ? ` (${importedCount} mục)` : ""} sang thiết bị LAN`
        : `Pushed successfully${importedCount > 0 ? ` (${importedCount} items)` : ""} to LAN peer`;
      setFeedback({ tone: "positive", text: msg });
      toastCtx?.toast({ title: msg, tone: "positive" });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? "Không gửi được dữ liệu sang thiết bị LAN"
            : "Failed to push to LAN peer";
      setFeedback({ tone: "negative", text: msg });
    } finally {
      setPeerBusy(false);
    }
  };

  const handleTwoWaySync = async () => {
    if (!peerAddress.trim()) return;
    setFeedback(null);
    setPeerBusy(true);
    try {
      // 1. Pull remote bundle & merge locally
      const remoteJson = await pullFromLanPeer(peerAddress.trim(), peerPin.trim());
      const report = importMussySyncBundleJson(remoteJson);
      // 2. Export newly merged bundle & push back to Android/Peer
      const mergedJson = exportMussySyncBundleJson();
      await pushToLanPeer(peerAddress.trim(), peerPin.trim(), mergedJson);
      if (status.running) {
        await updateLanSyncSnapshot(mergedJson);
      }
      const msg = formatReportText(
        report,
        "Đồng bộ 2 chiều hoàn tất",
        "Two-way sync complete",
      );
      setFeedback({ tone: "positive", text: msg });
      toastCtx?.toast({ title: msg, tone: "positive" });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? "Đồng bộ 2 chiều thất bại"
            : "Two-way LAN sync failed";
      setFeedback({ tone: "negative", text: msg });
    } finally {
      setPeerBusy(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mussy-lan-sync-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/68 p-4 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[rgb(var(--canvas-rgb))] text-[var(--text-primary)] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.65)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#ff6b3d]/15 text-[#ff6b3d]">
              <Wifi size={18} strokeWidth={2} />
            </div>
            <div>
              <h2
                id="mussy-lan-sync-title"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {isVi
                  ? "Đồng bộ Wi-Fi LAN (Desktop ↔ Android)"
                  : "Wi-Fi LAN Sync (Desktop ↔ Android)"}
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {isVi
                  ? "Truyền trực tiếp trong mạng Wi-Fi nội bộ qua mã QR & PIN 6 số — không đi qua máy chủ ngoài."
                  : "Direct local Wi-Fi transfer protected by a 6-digit PIN — zero cloud relay."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? "Đóng" : "Close"}
            className="mussy-focus-ring flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="grid gap-5 overflow-y-auto p-5 md:grid-cols-2">
          {/* Left: Share from this PC */}
          <div className="flex flex-col justify-between gap-4 rounded-[15px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb))] p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {isVi ? "Chia sẻ từ máy tính này" : "Share from this PC"}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-secondary)]">
                    {isVi
                      ? "Quét QR trên điện thoại hoặc nhập IP:Cổng vào Mussy Android."
                      : "Scan QR on phone or enter IP:Port in Mussy Android."}
                  </p>
                </div>
              </div>

              {status.running && status.shareUrl ? (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    <LanQrSvg payload={status.shareUrl} />
                    <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                      <div>
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isVi ? "Địa chỉ LAN" : "LAN Address"}
                        </p>
                        <p className="font-mono-time break-all text-[13px] font-semibold text-[var(--text-primary)]">
                          {status.localIp}:{status.port}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isVi ? "Mã PIN phiên này" : "Session PIN"}
                        </p>
                        <p className="font-mono-time text-[17px] font-bold tracking-wider text-[#ff6b3d]">
                          {status.pin}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl()}
                          className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)]/40"
                        >
                          {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          <span>
                            {copied
                              ? isVi
                                ? "Đã chép"
                                : "Copied"
                              : isVi
                                ? "Chép link"
                                : "Copy URL"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRefreshSnapshot()}
                          className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)]/40"
                        >
                          <RefreshCw size={12} />
                          <span>{isVi ? "Làm mới" : "Refresh"}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {status.lastEventMessage ? (
                    <p className="rounded-[9px] bg-emerald-500/12 px-3 py-2 text-[11.5px] font-medium text-emerald-500">
                      {status.lastEventMessage}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))]/45 p-4 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  {isVi
                    ? "Bấm 'Mở cổng LAN' để tạo mã QR và cổng web nội bộ. Bạn có thể mở Mussy Android → Cài đặt → Đồng bộ Wi-Fi LAN rồi nhập IP:Cổng + PIN để nhận ngay dữ liệu từ máy tính."
                    : "Click 'Start LAN Share' to open a local QR + Web portal. On Mussy Android, open Settings → Wi-Fi LAN Sync and enter the IP:Port + PIN to pull your library."}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!isDesktopRuntime || serverBusy}
              onClick={() =>
                void (status.running ? handleStopServer() : handleStartServer())
              }
              className={cn(
                "mussy-focus-ring inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] text-[12.5px] font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-50",
                status.running
                  ? "border border-red-500/35 bg-red-500/12 text-red-500 hover:bg-red-500/18"
                  : "bg-[#ff6b3d] text-white hover:opacity-92",
              )}
            >
              {status.running ? (
                <>
                  <Square size={13} strokeWidth={2.2} />
                  <span>{isVi ? "Dừng cổng LAN" : "Stop LAN Server"}</span>
                </>
              ) : (
                <>
                  <Wifi size={14} strokeWidth={2.2} />
                  <span>
                    {serverBusy
                      ? isVi
                        ? "Đang mở cổng..."
                        : "Starting..."
                      : isVi
                        ? "Mở cổng LAN & Tạo mã QR"
                        : "Start LAN Share & QR"}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Right: Connect to Android / another PC */}
          <div className="flex flex-col justify-between gap-4 rounded-[15px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb))] p-4">
            <div className="space-y-3">
              <div>
                <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {isVi
                    ? "Kết nối tới Mussy Android / PC khác"
                    : "Connect to Mussy Android / Peer"}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)]">
                  {isVi
                    ? "Bật 'Mở cổng LAN' trên điện thoại rồi nhập địa chỉ & mã PIN vào đây."
                    : "Start LAN Share on your Android phone, then enter its address & PIN here."}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="mussy-lan-peer-address"
                    className="block text-[11.5px] font-medium text-[var(--text-secondary)]"
                  >
                    {isVi
                      ? "Địa chỉ IP:Cổng hoặc dán link QR"
                      : "IP:Port address or pasted QR URL"}
                  </label>
                  <input
                    id="mussy-lan-peer-address"
                    type="text"
                    value={peerAddress}
                    onChange={(e) => handleAddressChange(e.target.value)}
                    placeholder="192.168.1.25:43210"
                    className="mussy-focus-ring font-mono-time h-9 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="mussy-lan-peer-pin"
                    className="block text-[11.5px] font-medium text-[var(--text-secondary)]"
                  >
                    {isVi ? "Mã PIN (6 chữ số)" : "6-Digit PIN"}
                  </label>
                  <input
                    id="mussy-lan-peer-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={peerPin}
                    onChange={(e) => setPeerPin(e.target.value)}
                    placeholder="123456"
                    className="mussy-focus-ring font-mono-time h-9 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-3 text-[12.5px] tracking-widest text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              </div>

              {feedback ? (
                <p
                  className={cn(
                    "rounded-[9px] px-3 py-2 text-[11.5px] font-medium",
                    feedback.tone === "positive"
                      ? "bg-emerald-500/12 text-emerald-500"
                      : "bg-red-500/12 text-red-400",
                  )}
                >
                  {feedback.text}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={!isDesktopRuntime || peerBusy || !peerAddress.trim()}
                onClick={() => void handleTwoWaySync()}
                className="mussy-focus-ring inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--text-primary)] text-[12.5px] font-semibold text-[rgb(var(--canvas-rgb))] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ArrowLeftRight size={14} strokeWidth={2.2} />
                <span>
                  {peerBusy
                    ? isVi
                      ? "Đang đồng bộ..."
                      : "Syncing..."
                    : isVi
                      ? "Đồng bộ 2 chiều (Gộp cả hai)"
                      : "Two-Way Sync (Merge Both)"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isDesktopRuntime || peerBusy || !peerAddress.trim()}
                  onClick={() => void handlePull()}
                  className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)]/40 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ArrowDownToLine size={13} strokeWidth={1.8} />
                  <span>{isVi ? "Nhận về PC" : "Pull to PC"}</span>
                </button>
                <button
                  type="button"
                  disabled={!isDesktopRuntime || peerBusy || !peerAddress.trim()}
                  onClick={() => void handlePush()}
                  className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)]/40 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ArrowUpFromLine size={13} strokeWidth={1.8} />
                  <span>{isVi ? "Gửi sang máy" : "Push to Peer"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
