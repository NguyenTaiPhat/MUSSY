import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Laptop,
  Link2,
  Link2Off,
  Play,
  Radar,
  RefreshCw,
  Smartphone,
  Square,
  Wifi,
  X,
} from "lucide-react";
import {
  discoverLanPeers,
  isTauriRuntime,
  pairLanByPin,
  pullFromLanPeer,
  pushToLanPeer,
  startLanSyncServer,
  stopLanSyncServer,
  unpairLanPeer,
  updateLanPlaybackSnapshot,
  updateLanSyncSnapshot,
  type DiscoveredLanPeer,
  type LanSyncServerStatus,
} from "@/lib/desktop/tauri-bridge";
import {
  exportMussySyncBundleJson,
  importMussySyncBundleJson,
  type SyncImportReport,
} from "@/lib/sync/mussy-sync-bundle";
import { cn } from "@/lib/utils/cn";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import {
  acknowledgePeerPauseIfNeeded,
  applyIncomingLanPlayback,
  buildDesktopPlaybackPayload,
  EMPTY_LAN_SERVER_STATUS,
  useLanConnectStore,
} from "@/stores/lan-connect-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";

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
    <div className="aspect-square w-[160px] shrink-0 overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-white p-1.5 shadow-sm select-none">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="h-full w-full"
        role="img"
        aria-label="Mussy Wi-Fi LAN Connect QR Code"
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

  const pairedPeer = useLanConnectStore((s) => s.pairedPeer);
  const discoveredPeers = useLanConnectStore((s) => s.discoveredPeers);
  const liveFollowEnabled = useLanConnectStore((s) => s.liveFollowEnabled);
  const autoPausePeerOnReceive = useLanConnectStore(
    (s) => s.autoPausePeerOnReceive,
  );
  const setPairedPeer = useLanConnectStore((s) => s.setPairedPeer);
  const setDiscoveredPeers = useLanConnectStore((s) => s.setDiscoveredPeers);
  const setLiveFollowEnabled = useLanConnectStore(
    (s) => s.setLiveFollowEnabled,
  );
  const setAutoPausePeerOnReceive = useLanConnectStore(
    (s) => s.setAutoPausePeerOnReceive,
  );
  const handoffPlaybackToPeer = useLanConnectStore(
    (s) => s.handoffPlaybackToPeer,
  );
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  const [serverBusy, setServerBusy] = useState(false);
  const [peerBusy, setPeerBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [showManualIp, setShowManualIp] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState<DiscoveredLanPeer | null>(
    null,
  );
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);

  const autoStartedRef = useRef(false);

  const isDesktopRuntime = isTauriRuntime();

  useEffect(() => {
    if (!open) {
      autoStartedRef.current = false;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Auto-start LAN portal + run zero-config UDP discovery when the modal opens
  useEffect(() => {
    if (!open || !isDesktopRuntime || autoStartedRef.current) return;
    autoStartedRef.current = true;

    const boot = async () => {
      if (!status.running) {
        setServerBusy(true);
        try {
          const started = await startLanSyncServer(exportMussySyncBundleJson());
          const snap = buildDesktopPlaybackPayload("sync");
          if (snap) {
            await updateLanPlaybackSnapshot(JSON.stringify(snap));
          }
          onStatusChange(started);
        } catch {
          // user can retry manually
        } finally {
          setServerBusy(false);
        }
      }
      setScanning(true);
      try {
        const peers = await discoverLanPeers();
        setDiscoveredPeers(peers);
        if (peers.length === 1 && peers[0]) {
          setSelectedPeer(peers[0]);
        }
      } finally {
        setScanning(false);
      }
    };
    void boot();
  }, [open, isDesktopRuntime, status.running, onStatusChange, setDiscoveredPeers]);

  if (!open || typeof document === "undefined") return null;

  const handleScanPeers = async () => {
    setScanning(true);
    setFeedback(null);
    try {
      const peers = await discoverLanPeers();
      setDiscoveredPeers(peers);
      if (peers.length === 1 && peers[0]) {
        setSelectedPeer(peers[0]);
      }
      if (peers.length === 0) {
        setFeedback({
          tone: "negative",
          text: isVi
            ? "Chưa thấy thiết bị Mussy nào trên Wi-Fi. Hãy mở 'Kết nối nhanh' trên điện thoại rồi quét lại."
            : "No Mussy devices found on Wi-Fi yet. Open Quick Connect on your phone and rescan.",
        });
      }
    } finally {
      setScanning(false);
    }
  };

  const handleManualAddressChange = (raw: string) => {
    setManualAddress(raw);
    const tokenMatch = raw.match(/[?&](?:token|pin)=(\d{4,8})/i);
    if (tokenMatch?.[1]) {
      setPinInput(tokenMatch[1].slice(0, 6));
    }
  };

  const handleStartServer = async () => {
    setFeedback(null);
    setServerBusy(true);
    try {
      const started = await startLanSyncServer(exportMussySyncBundleJson());
      const snap = buildDesktopPlaybackPayload("sync");
      if (snap) {
        await updateLanPlaybackSnapshot(JSON.stringify(snap));
      }
      onStatusChange(started);
    } catch (err) {
      setFeedback({
        tone: "negative",
        text:
          err instanceof Error
            ? err.message
            : isVi
              ? "Không mở được cổng LAN"
              : "Failed to start LAN server",
      });
    } finally {
      setServerBusy(false);
    }
  };

  const handleStopServer = async () => {
    setServerBusy(true);
    try {
      await stopLanSyncServer();
      setPairedPeer(null);
      onStatusChange(EMPTY_LAN_SERVER_STATUS);
    } finally {
      setServerBusy(false);
    }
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

  const handleQuickPair = async () => {
    const cleanPin = pinInput.replace(/\D/g, "").slice(0, 6);
    const explicitHost = manualAddress.trim()
      ? manualAddress.trim()
      : selectedPeer
        ? `${selectedPeer.ip}:${selectedPeer.port}`
        : null;

    if (cleanPin.length !== 6 && !manualAddress.includes("token=")) {
      setFeedback({
        tone: "negative",
        text: isVi
          ? "Vui lòng nhập đủ mã 6 chữ số trên điện thoại."
          : "Please enter the 6-digit PIN shown on your phone.",
      });
      return;
    }

    setFeedback(null);
    setPeerBusy(true);
    try {
      const bundleJson = exportMussySyncBundleJson();
      const localPlayback = buildDesktopPlaybackPayload("sync");
      const pairRes = await pairLanByPin({
        pin: cleanPin,
        hostOrUrl: explicitHost,
        bundleJson,
        playbackJson: localPlayback ? JSON.stringify(localPlayback) : null,
      });
      setPairedPeer(pairRes.pairedPeer);
      setPinInput("");

      // Immediate playback continuity: if the phone is playing something, continue playing it right on PC!
      let continuedTrack: string | undefined;
      if (pairRes.remotePlayback?.track) {
        const applied = applyIncomingLanPlayback(
          { ...pairRes.remotePlayback, action: "handoff" },
          { forceApply: true },
        );
        if (applied.applied) {
          continuedTrack = applied.trackTitle;
          await acknowledgePeerPauseIfNeeded(applied.shouldPausePeer);
        }
      }

      const okMsg = continuedTrack
        ? isVi
          ? `Đã kết nối ${pairRes.pairedPeer.deviceName} · Đang phát tiếp "${continuedTrack}"`
          : `Connected to ${pairRes.pairedPeer.deviceName} · Continuing "${continuedTrack}"`
        : isVi
          ? `Đã kết nối tức thời với ${pairRes.pairedPeer.deviceName}`
          : `Instantly paired with ${pairRes.pairedPeer.deviceName}`;
      setFeedback({ tone: "positive", text: okMsg });
      toastCtx?.toast({ title: okMsg, tone: "positive" });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? "Không ghép đôi được thiết bị LAN"
            : "Failed to pair with LAN peer";
      setFeedback({ tone: "negative", text: msg });
    } finally {
      setPeerBusy(false);
    }
  };

  const handleUnpair = async () => {
    setPeerBusy(true);
    try {
      await unpairLanPeer();
      setPairedPeer(null);
      setFeedback(null);
    } finally {
      setPeerBusy(false);
    }
  };

  const handleHandoffToPhone = async () => {
    if (!pairedPeer) return;
    setPeerBusy(true);
    setFeedback(null);
    try {
      const ok = await handoffPlaybackToPeer(true);
      const msg = ok
        ? isVi
          ? `Đã chuyển phát "${currentTrack?.title ?? "bài hiện tại"}" sang ${pairedPeer.deviceName}`
          : `Handed off "${currentTrack?.title ?? "current track"}" to ${pairedPeer.deviceName}`
        : isVi
          ? "Chưa có bài nhạc YouTube nào đang phát để chuyển"
          : "No active YouTube track to hand off";
      setFeedback({ tone: ok ? "positive" : "negative", text: msg });
      toastCtx?.toast({ title: msg, tone: ok ? "positive" : "negative" });
    } finally {
      setPeerBusy(false);
    }
  };

  const formatReportText = (
    report: SyncImportReport,
    prefixVi: string,
    prefixEn: string,
  ) =>
    isVi
      ? `${prefixVi}: +${report.likedImported} thích · ${report.playlistsImported} playlist · +${report.albumsImported} album`
      : `${prefixEn}: +${report.likedImported} liked · ${report.playlistsImported} playlists · +${report.albumsImported} albums`;

  const handleTwoWayLibrarySync = async () => {
    const targetAddr = pairedPeer
      ? `${pairedPeer.ip}:${pairedPeer.port}`
      : manualAddress.trim();
    const targetPin = pairedPeer ? pairedPeer.pin : pinInput.trim();
    if (!targetAddr) return;

    setFeedback(null);
    setPeerBusy(true);
    try {
      const remoteJson = await pullFromLanPeer(targetAddr, targetPin);
      const report = importMussySyncBundleJson(remoteJson);
      const mergedJson = exportMussySyncBundleJson();
      await pushToLanPeer(targetAddr, targetPin, mergedJson);
      if (status.running) {
        await updateLanSyncSnapshot(mergedJson);
      }
      const msg = formatReportText(
        report,
        "Đồng bộ thư viện 2 chiều hoàn tất",
        "Two-way library sync complete",
      );
      setFeedback({ tone: "positive", text: msg });
      toastCtx?.toast({ title: msg, tone: "positive" });
    } catch (err) {
      setFeedback({
        tone: "negative",
        text:
          err instanceof Error
            ? err.message
            : isVi
              ? "Đồng bộ 2 chiều thất bại"
              : "Two-way sync failed",
      });
    } finally {
      setPeerBusy(false);
    }
  };

  const cleanPinDigits = pinInput.replace(/\D/g, "").slice(0, 6);
  const canSubmitPair =
    isDesktopRuntime &&
    !peerBusy &&
    (cleanPinDigits.length === 6 || manualAddress.includes("token="));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mussy-lan-sync-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/72 p-4 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[90vh] w-full max-w-[780px] flex-col overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-[11px]",
                pairedPeer
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-[#ff6b3d]/15 text-[#ff6b3d]",
              )}
            >
              <Wifi size={18} strokeWidth={2} />
            </div>
            <div>
              <h2
                id="mussy-lan-sync-title"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {isVi
                  ? "Mussy Connect · Ghép đôi nhanh & Phát tiếp tức thời"
                  : "Mussy Connect · Instant Pairing & Live Handoff"}
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {isVi
                  ? "Nhập mã 6 số hoặc quét QR trên điện thoại — không cần gõ IP, nhạc đang nghe tự phát tiếp tức thì."
                  : "Enter a 6-digit PIN or scan QR on your phone — zero IP typing, instant playback continuity."}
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
        <div className="grid gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Left: QR + 6-digit PIN from this PC */}
          <div className="flex flex-col justify-between gap-4 rounded-[15px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb))] p-4">
            <div className="space-y-3">
              <div>
                <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {isVi
                    ? "Quét QR hoặc nhập mã của máy tính"
                    : "Scan QR or enter this PC's PIN"}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)]">
                  {isVi
                    ? "Mở Mussy Android → Kết nối nhanh → Quét mã QR hoặc nhập 6 số dưới đây."
                    : "Open Mussy Android → Quick Connect → Scan QR or enter this 6-digit PIN."}
                </p>
              </div>

              {status.running && status.shareUrl ? (
                <div className="space-y-3 pt-0.5">
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    <LanQrSvg payload={status.shareUrl} />
                    <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                      <div>
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isVi ? "Mã ghép đôi 6 số" : "6-Digit Pairing PIN"}
                        </p>
                        <p className="font-mono-time text-[24px] font-bold tracking-[0.18em] text-[#ff6b3d]">
                          {status.pin}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isVi ? "Địa chỉ Wi-Fi LAN" : "LAN Address"}
                        </p>
                        <p className="font-mono-time break-all text-[12px] font-medium text-[var(--text-secondary)]">
                          {status.localIp}:{status.port}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl()}
                          className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)]/40"
                        >
                          {copied ? (
                            <Check size={12} className="text-emerald-500" />
                          ) : (
                            <Copy size={12} />
                          )}
                          <span>
                            {copied
                              ? isVi
                                ? "Đã chép"
                                : "Copied"
                              : isVi
                                ? "Chép link"
                                : "Copy link"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStartServer()}
                          disabled={serverBusy}
                          className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)]/40"
                        >
                          <RefreshCw size={12} />
                          <span>{isVi ? "Đổi mã" : "New PIN"}</span>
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
                <div className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))]/55 p-4 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  {serverBusy
                    ? isVi
                      ? "Đang tự động mở cổng Wi-Fi LAN & phát tín hiệu nhận diện..."
                      : "Starting local Wi-Fi LAN portal..."
                    : isVi
                      ? "Bấm 'Mở cổng LAN' để tạo mã QR & PIN 6 số cho điện thoại quét kết nối."
                      : "Click 'Start LAN Portal' to generate a QR code & 6-digit PIN."}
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
                  ? "border border-red-500/35 bg-red-500/12 text-red-400 hover:bg-red-500/18"
                  : "bg-[#ff6b3d] text-white hover:opacity-92",
              )}
            >
              {status.running ? (
                <>
                  <Square size={13} strokeWidth={2.2} />
                  <span>{isVi ? "Dừng cổng LAN" : "Stop LAN Portal"}</span>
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
                        : "Start LAN Portal & QR"}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Right: Active Paired Session OR 6-Digit PIN Quick Connect */}
          <div className="flex flex-col justify-between gap-4 rounded-[15px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb))] p-4">
            {pairedPeer ? (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 rounded-[12px] border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                        {pairedPeer.platform === "android" ? (
                          <Smartphone size={16} />
                        ) : (
                          <Laptop size={16} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {pairedPeer.deviceName}
                          </p>
                        </div>
                        <p className="font-mono-time text-[11px] text-emerald-400/90">
                          {isVi ? "Đã kết nối trực tiếp · " : "Live linked · "}
                          {pairedPeer.ip}:{pairedPeer.port}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Live Handoff Controls */}
                  <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))]/60 p-3">
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                      <div>
                        <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                          {isVi
                            ? "Tự phát tiếp khi điện thoại đổi bài"
                            : "Auto-continue when phone plays"}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {isVi
                            ? "Điện thoại bấm nhạc nào, PC tự phát tiếp đúng giây."
                            : "PC mirrors & continues tracks played on phone."}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={liveFollowEnabled}
                        onChange={(e) => setLiveFollowEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#ff6b3d]"
                      />
                    </label>
                    <div className="h-px bg-[var(--border-hairline)]" />
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                      <div>
                        <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                          {isVi
                            ? "Tự dừng loa điện thoại khi PC phát"
                            : "Auto-pause phone when PC takes over"}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {isVi
                            ? "Tránh bị vang 2 loa cùng lúc (tắt nếu muốn phát song song)."
                            : "Avoids dual-speaker echo (disable for simultaneous playback)."}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={autoPausePeerOnReceive}
                        onChange={(e) =>
                          setAutoPausePeerOnReceive(e.target.checked)
                        }
                        className="h-4 w-4 accent-[#ff6b3d]"
                      />
                    </label>
                  </div>

                  {feedback ? (
                    <p
                      className={cn(
                        "rounded-[9px] px-3 py-2 text-[11.5px] font-medium",
                        feedback.tone === "positive"
                          ? "bg-emerald-500/12 text-emerald-400"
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
                    disabled={peerBusy || !currentTrack}
                    onClick={() => void handleHandoffToPhone()}
                    className="mussy-focus-ring inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#ff6b3d] text-[12.5px] font-semibold text-white transition-opacity hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play size={13} strokeWidth={2.3} />
                    <span>
                      {isVi
                        ? `Phát tiếp sang ${pairedPeer.deviceName}`
                        : `Hand off playback to ${pairedPeer.deviceName}`}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={peerBusy}
                      onClick={() => void handleTwoWayLibrarySync()}
                      className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)]/40 disabled:opacity-45"
                    >
                      <ArrowLeftRight size={13} />
                      <span>
                        {isVi ? "Đồng bộ thư viện" : "Sync Library"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={peerBusy}
                      onClick={() => void handleUnpair()}
                      className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-red-500/30 bg-red-500/10 px-2.5 text-[12px] font-medium text-red-400 hover:bg-red-500/16 disabled:opacity-45"
                    >
                      <Link2Off size={13} />
                      <span>{isVi ? "Ngắt kết nối" : "Disconnect"}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                        {isVi
                          ? "Nhập mã 6 số để kết nối nhanh"
                          : "Enter 6-Digit PIN to Pair"}
                      </p>
                      <p className="text-[11.5px] text-[var(--text-secondary)]">
                        {isVi
                          ? "Tự dò điện thoại trên cùng Wi-Fi — chỉ cần gõ 6 số là phát tiếp ngay."
                          : "Auto-discovers phones on Wi-Fi — just enter the 6-digit PIN."}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={scanning || !isDesktopRuntime}
                      onClick={() => void handleScanPeers()}
                      title={isVi ? "Quét lại thiết bị Wi-Fi" : "Scan LAN"}
                      className="mussy-focus-ring inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <Radar
                        size={12}
                        className={cn(scanning && "animate-spin text-[#ff6b3d]")}
                      />
                      <span>{isVi ? "Quét LAN" : "Scan"}</span>
                    </button>
                  </div>

                  {/* Discovered devices on Wi-Fi */}
                  {discoveredPeers.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {discoveredPeers.map((peer) => {
                        const active = selectedPeer?.deviceId === peer.deviceId;
                        return (
                          <button
                            key={peer.deviceId}
                            type="button"
                            onClick={() =>
                              setSelectedPeer(active ? null : peer)
                            }
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                              active
                                ? "border-[#ff6b3d]/60 bg-[#ff6b3d]/15 text-[#ff6b3d]"
                                : "border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] text-[var(--text-primary)] hover:border-[var(--text-muted)]/40",
                            )}
                          >
                            <Smartphone size={12} />
                            <span>{peer.deviceName}</span>
                            <span className="font-mono-time text-[10px] opacity-70">
                              {peer.ip}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Big 6-digit PIN input */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mussy-lan-peer-pin"
                      className="block text-[11.5px] font-medium text-[var(--text-secondary)]"
                    >
                      {isVi ? "Mã ghép đôi 6 chữ số" : "6-Digit Pairing PIN"}
                    </label>
                    <input
                      id="mussy-lan-peer-pin"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinInput}
                      onChange={(e) =>
                        setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && canSubmitPair) {
                          void handleQuickPair();
                        }
                      }}
                      placeholder="• • • • • •"
                      className="mussy-focus-ring font-mono-time h-12 w-full rounded-[12px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-4 text-center text-[22px] font-bold tracking-[0.35em] text-[var(--text-primary)] placeholder:tracking-[0.25em] placeholder:text-[var(--text-muted)]"
                    />
                  </div>

                  {/* Collapsible Manual IP:Port / QR URL fallback */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowManualIp((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                    >
                      {showManualIp ? (
                        <ChevronUp size={13} />
                      ) : (
                        <ChevronDown size={13} />
                      )}
                      <span>
                        {isVi
                          ? "Hoặc nhập IP:Cổng / dán link QR thủ công"
                          : "Or enter IP:Port / QR URL manually"}
                      </span>
                    </button>

                    {showManualIp ? (
                      <div className="mt-2">
                        <input
                          id="mussy-lan-peer-address"
                          type="text"
                          value={manualAddress}
                          onChange={(e) =>
                            handleManualAddressChange(e.target.value)
                          }
                          placeholder="192.168.1.25:43210"
                          className="mussy-focus-ring font-mono-time h-9 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb))] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                      </div>
                    ) : null}
                  </div>

                  {feedback ? (
                    <p
                      className={cn(
                        "rounded-[9px] px-3 py-2 text-[11.5px] font-medium",
                        feedback.tone === "positive"
                          ? "bg-emerald-500/12 text-emerald-400"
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
                    disabled={!canSubmitPair}
                    onClick={() => void handleQuickPair()}
                    className="mussy-focus-ring inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--cta-primary-bg)] text-[13px] font-semibold text-[var(--cta-primary-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Link2 size={15} strokeWidth={2.2} />
                    <span>
                      {peerBusy
                        ? isVi
                          ? "Đang dò Wi-Fi & ghép đôi..."
                          : "Discovering & pairing..."
                        : isVi
                          ? "Kết nối nhanh & Phát tiếp tức thời"
                          : "Quick Pair & Live Sync"}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
