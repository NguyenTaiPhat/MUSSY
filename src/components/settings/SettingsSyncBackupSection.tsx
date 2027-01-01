import { useRef, useState } from "react";
import { Download, QrCode, Upload, Wifi } from "lucide-react";
import {
  SettingsControlRow,
  SettingsGroup,
} from "@/components/settings/SettingsSectionPrimitives";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import {
  exportSyncBundleFileNative,
  importSyncBundleFileNative,
  isTauriRuntime,
  updateLanSyncSnapshot,
} from "@/lib/desktop/tauri-bridge";
import {
  exportMussySyncBundle,
  exportMussySyncBundleJson,
  importMussySyncBundleJson,
} from "@/lib/sync/mussy-sync-bundle";
import { useLanConnectStore } from "@/stores/lan-connect-store";
import { useTranslation } from "@/stores/language-store";
import { useUserLibraryStore } from "@/stores/user-library-store";

export function SettingsSyncBackupSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const toastCtx = useOptionalToast();

  const likedCount = useUserLibraryStore((s) => s.likedTracks.length);
  const playlistCount = useUserLibraryStore((s) => s.playlists.length);
  const albumCount = useUserLibraryStore((s) => s.savedAlbums.length);

  const lanStatus = useLanConnectStore((s) => s.serverStatus);
  const pairedPeer = useLanConnectStore((s) => s.pairedPeer);
  const openLanModal = useLanConnectStore((s) => s.openModal);

  const [syncBusy, setSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportJson = async () => {
    if (syncBusy) return;
    setSyncBusy(true);
    try {
      const bundle = exportMussySyncBundle();
      const jsonText = JSON.stringify(bundle, null, 2);

      if (isTauriRuntime()) {
        const savedPath = await exportSyncBundleFileNative(
          jsonText,
          "mussy-backup.mussy-sync.json",
        );
        if (!savedPath) return; // user cancelled native dialog
      } else {
        const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "mussy-backup.mussy-sync.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }

      toastCtx?.toast({
        title: isVi
          ? `Đã xuất sao lưu: ${bundle.likedTracks.length} bài thích · ${bundle.playlists.length} playlist`
          : `Backup exported: ${bundle.likedTracks.length} liked · ${bundle.playlists.length} playlists`,
        tone: "positive",
      });
    } catch (err) {
      toastCtx?.toast({
        title:
          err instanceof Error
            ? err.message
            : isVi
              ? "Xuất tệp sao lưu thất bại"
              : "Failed to export backup",
        tone: "negative",
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const applyImportedJson = async (rawJson: string) => {
    const report = importMussySyncBundleJson(rawJson);
    if (lanStatus.running && isTauriRuntime()) {
      await updateLanSyncSnapshot(exportMussySyncBundleJson());
    }
    toastCtx?.toast({
      title: isVi
        ? `Đã khôi phục ${report.totalItems} mục (+${report.likedImported} thích · ${report.playlistsImported} playlist)`
        : `Restored ${report.totalItems} items (+${report.likedImported} liked · ${report.playlistsImported} playlists)`,
      tone: "positive",
    });
  };

  const handleImportJson = async () => {
    if (syncBusy) return;
    if (!isTauriRuntime()) {
      fileInputRef.current?.click();
      return;
    }
    setSyncBusy(true);
    try {
      const rawJson = await importSyncBundleFileNative();
      if (!rawJson) return; // user cancelled native dialog
      await applyImportedJson(rawJson);
    } catch (err) {
      toastCtx?.toast({
        title:
          err instanceof Error
            ? err.message
            : isVi
              ? "Nhập sao lưu thất bại: tệp không hợp lệ"
              : "Failed to import backup file",
        tone: "negative",
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleWebFileSelected = async (file: File | null) => {
    if (!file) return;
    setSyncBusy(true);
    try {
      const rawJson = await file.text();
      await applyImportedJson(rawJson);
    } catch (err) {
      toastCtx?.toast({
        title:
          err instanceof Error
            ? err.message
            : isVi
              ? "Nhập sao lưu thất bại: tệp không hợp lệ"
              : "Failed to import backup file",
        tone: "negative",
      });
    } finally {
      setSyncBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <>
      <SettingsGroup
        title={
          isVi
            ? "Đồng bộ & Sao lưu (Desktop ↔ Android)"
            : "Sync & Backup (Desktop ↔ Android)"
        }
        description={
          isVi
            ? "Sao lưu hoặc gộp Bài đã thích, Playlist, Album, Sound Studio DSP, Giao diện & lời bài hát qua .mussy-sync.json hoặc Wi-Fi LAN."
            : "Backup or merge Liked Songs, Playlists, Albums, Sound Studio DSP, Appearance & custom lyrics via .mussy-sync.json or Wi-Fi LAN."
        }
        headerAction={
          pairedPeer ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-500">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>{pairedPeer.deviceName}</span>
            </span>
          ) : lanStatus.running ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-500">
              <Wifi size={13} strokeWidth={2.1} />
              <span>
                PIN {lanStatus.pin}
              </span>
            </span>
          ) : (
            <span className="text-[12px] text-[var(--text-muted)]">
              {likedCount} {isVi ? "thích" : "liked"} · {playlistCount} playlist ·{" "}
              {albumCount} album
            </span>
          )
        }
      >
        <SettingsControlRow
          stackOnMobile
          label={
            isVi ? "Tệp sao lưu .mussy-sync.json" : "Backup file (.mussy-sync.json)"
          }
          description={
            isVi
              ? "Chuẩn tương thích 1:1 giữa Mussy Windows và Mussy Android — nhập sẽ gộp thông minh, không ghi đè mất thư viện hiện có."
              : "1:1 cross-platform schema shared with Mussy Android — importing merges safely without wiping your library."
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncBusy}
              onClick={() => void handleExportJson()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-muted)]/35 hover:bg-[var(--bg-card)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={13} strokeWidth={1.8} className="text-[var(--accent)]" />
              <span>{isVi ? "Xuất tệp JSON" : "Export JSON"}</span>
            </button>
            <button
              type="button"
              disabled={syncBusy}
              onClick={() => void handleImportJson()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-muted)]/35 hover:bg-[var(--bg-card)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={13} strokeWidth={1.8} />
              <span>{isVi ? "Nhập tệp JSON" : "Import JSON"}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) =>
                void handleWebFileSelected(e.target.files?.[0] ?? null)
              }
            />
          </div>
        </SettingsControlRow>

        <SettingsControlRow
          stackOnMobile
          label={
            isVi
              ? "Mussy Connect · Ghép đôi nhanh & Phát tiếp"
              : "Mussy Connect · Quick Pair & Live Handoff"
          }
          description={
            pairedPeer
              ? isVi
                ? `Đang kết nối trực tiếp với ${pairedPeer.deviceName} — nhạc phát trên điện thoại tự phát tiếp trên PC.`
                : `Live linked with ${pairedPeer.deviceName} — phone playback continues automatically on PC.`
              : lanStatus.running
                ? isVi
                  ? `Cổng LAN đang mở · Mã ghép đôi 6 số: ${lanStatus.pin}`
                  : `LAN portal active · 6-digit pairing PIN: ${lanStatus.pin}`
                : isVi
                  ? "Nhập mã 6 số hoặc quét QR trên điện thoại — không cần gõ IP, tự động phát tiếp tức thời 2 chiều."
                  : "Enter a 6-digit PIN or scan QR on your phone — zero IP typing, instant two-way playback handoff."
          }
        >
          <button
            type="button"
            onClick={openLanModal}
            className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
          >
            <QrCode size={14} strokeWidth={1.9} />
            <span>
              {pairedPeer
                ? isVi
                  ? "Quản lý kết nối"
                  : "Manage Link"
                : lanStatus.running
                  ? isVi
                    ? "Xem QR & PIN"
                    : "View QR & PIN"
                  : isVi
                    ? "Kết nối nhanh"
                    : "Quick Connect"}
            </span>
          </button>
        </SettingsControlRow>
      </SettingsGroup>
    </>
  );
}
