import { useEffect } from "react";
import { CircleCheck } from "@/components/ui/CircleCheck";
import {
  CollapsiblePanel,
  SegmentedControl,
  SettingsControlRow,
  SettingsGroup,
  SettingsToggleRow,
} from "@/components/settings/SettingsSectionPrimitives";
import { SPONSORBLOCK_CATEGORY_LABELS } from "@/lib/audio/sponsorblock";
import type { StreamAudioQuality } from "@/lib/desktop/audio-stream-bridge";
import {
  ALL_SPONSORBLOCK_CATEGORIES,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";

export function SettingsAudioSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const hydrate = useAudioDspStore((s) => s.hydrate);
  const audioQuality = useAudioDspStore((s) => s.audioQuality);
  const setAudioQuality = useAudioDspStore((s) => s.setAudioQuality);
  const directAudioEnabled = useAudioDspStore((s) => s.directAudioEnabled);
  const setDirectAudioEnabled = useAudioDspStore(
    (s) => s.setDirectAudioEnabled,
  );
  const preferVideoPlayback = useAudioDspStore((s) => s.preferVideoPlayback);
  const setPreferVideoPlayback = useAudioDspStore(
    (s) => s.setPreferVideoPlayback,
  );
  const eightDEnabled = useAudioDspStore((s) => s.eightDEnabled);
  const setEightDEnabled = useAudioDspStore((s) => s.setEightDEnabled);
  const reverbEnabled = useAudioDspStore((s) => s.reverbEnabled);
  const setReverbEnabled = useAudioDspStore((s) => s.setReverbEnabled);
  const delayEnabled = useAudioDspStore((s) => s.delayEnabled);
  const setDelayEnabled = useAudioDspStore((s) => s.setDelayEnabled);
  const eqEnabled = useAudioDspStore((s) => s.eqEnabled);
  const setEqEnabled = useAudioDspStore((s) => s.setEqEnabled);
  const sponsorBlockEnabled = useAudioDspStore((s) => s.sponsorBlockEnabled);
  const setSponsorBlockEnabled = useAudioDspStore(
    (s) => s.setSponsorBlockEnabled,
  );
  const sponsorBlockCategories = useAudioDspStore(
    (s) => s.sponsorBlockCategories,
  );
  const toggleSponsorBlockCategory = useAudioDspStore(
    (s) => s.toggleSponsorBlockCategory,
  );

  const crossfadeSeconds = usePlayerStore((s) => s.crossfadeSeconds);
  const setCrossfadeSeconds = usePlayerStore((s) => s.setCrossfadeSeconds);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const dspDisabledByPref = !directAudioEnabled || preferVideoPlayback;
  const crossfadePresets = ["0", "3", "5", "8", "12"];
  const isCustomCrossfade = !crossfadePresets.includes(String(crossfadeSeconds));

  return (
    <div className="space-y-6">
      <SettingsGroup
        title={isVi ? "Luồng phát & Chất lượng" : "Streaming & Playback"}
        description={
          isVi
            ? "Chọn chất lượng âm thanh YouTube Music và cách xử lý luồng phát."
            : "Configure YouTube Music stream quality, crossfade, and direct audio engine."
        }
      >
        <SettingsControlRow
          stackOnMobile
          label={isVi ? "Chất lượng nhạc" : "Streaming quality"}
          description={
            isVi
              ? "Tự dùng cookies YouTube Music Premium cho luồng bit-rate cao nhất khả dụng."
              : "Uses synced YouTube Music Premium cookies when available."
          }
        >
          <SegmentedControl<StreamAudioQuality>
            ariaLabel={
              isVi
                ? "Chất lượng phát trực tuyến"
                : "Streaming audio quality"
            }
            value={audioQuality}
            onChange={setAudioQuality}
            options={[
              { id: "low", label: "66k Opus" },
              { id: "medium", label: "129k Opus" },
              { id: "high_opus", label: "256k Opus" },
              { id: "high_aac", label: "256k AAC" },
            ]}
          />
        </SettingsControlRow>

        <SettingsControlRow
          stackOnMobile
          label={isVi ? "Chuyển bài chồng âm (Crossfade)" : "Crossfade duration"}
          description={
            isVi
              ? `Đan âm mượt khi chuyển sang bài kế tiếp (0s để tắt)${isCustomCrossfade ? ` · Đang đặt ${crossfadeSeconds}s` : ""}.`
              : `Smooth volume blend when transitioning to the next track (0s disables)${isCustomCrossfade ? ` · Currently ${crossfadeSeconds}s` : ""}.`
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {isCustomCrossfade ? (
              <span className="font-mono-time rounded-md border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2 py-1 text-[11.5px] font-semibold text-[var(--accent)]">
                {crossfadeSeconds}s
              </span>
            ) : null}
            <SegmentedControl
              ariaLabel={isVi ? "Thời gian chồng âm" : "Crossfade duration"}
              value={String(crossfadeSeconds)}
              onChange={(val) => setCrossfadeSeconds(Number(val))}
              options={[
                { id: "0", label: "0s" },
                { id: "3", label: "3s" },
                { id: "5", label: "5s" },
                { id: "8", label: "8s" },
                { id: "12", label: "12s" },
              ]}
            />
          </div>
        </SettingsControlRow>

        <SettingsToggleRow
          label={
            isVi
              ? "Ưu tiên luồng Audio trực tiếp"
              : "Prefer direct audio streaming"
          }
          description={
            isVi
              ? "Bật hiệu ứng DSP và phát nền mượt. Tự động fallback sang trình phát YouTube khi luồng trực tiếp lỗi."
              : "Enables DSP effects and background playback with automatic YouTube IFrame fallback."
          }
          checked={directAudioEnabled}
          onChange={setDirectAudioEnabled}
        />

        <SettingsToggleRow
          label={
            isVi
              ? "Chế độ tương thích YouTube IFrame"
              : "YouTube IFrame compatibility mode"
          }
          description={
            isVi
              ? "Dùng trình phát YouTube nhúng thay vì luồng âm thanh trực tiếp (tạm tắt toàn bộ hiệu ứng DSP)."
              : "Uses embedded YouTube player instead of direct audio stream (disables all DSP effects)."
          }
          checked={preferVideoPlayback}
          onChange={setPreferVideoPlayback}
        />
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Hiệu ứng âm thanh (DSP)" : "Sound Effects (DSP)"}
        description={
          isVi
            ? "Bật nhanh các hiệu ứng; chỉnh thông số chi tiết ở nút Studio Âm thanh trên thanh phát."
            : "Quick toggles; fine-tune presets and curves in Sound Studio on the player dock."
        }
      >
        {dspDisabledByPref ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-300"
          >
            <span>
              {isVi
                ? "Hiệu ứng DSP đang tạm ngưng vì Luồng Audio trực tiếp đang tắt hoặc Chế độ YouTube IFrame đang bật."
                : "DSP effects are currently bypassed because Direct Audio is off or YouTube IFrame mode is enabled."}
            </span>
            <button
              type="button"
              onClick={() => {
                setDirectAudioEnabled(true);
                setPreferVideoPlayback(false);
              }}
              className="rounded-md bg-amber-500/20 px-2.5 py-1 text-[11.5px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/30"
            >
              {isVi ? "Bật lại DSP" : "Re-enable DSP"}
            </button>
          </div>
        ) : null}
        <SettingsToggleRow
          label={isVi ? "Bộ chỉnh âm 10 dải tần (EQ)" : "10-Band Equalizer (EQ)"}
          checked={eqEnabled}
          onChange={setEqEnabled}
        />
        <SettingsToggleRow
          label={isVi ? "8D Audio (Xoay 360°)" : "8D Audio Rotation"}
          checked={eightDEnabled}
          onChange={setEightDEnabled}
        />
        <SettingsToggleRow
          label={isVi ? "Độ vang (Convolution Reverb)" : "Convolution Reverb"}
          checked={reverbEnabled}
          onChange={setReverbEnabled}
        />
        <SettingsToggleRow
          label={isVi ? "Độ trễ (Delay / Echo)" : "Delay / Echo"}
          checked={delayEnabled}
          onChange={setDelayEnabled}
        />
      </SettingsGroup>

      <SettingsGroup
        title="SponsorBlock"
        description={
          isVi
            ? "Tự động bỏ qua quảng cáo, intro, outro hoặc đoạn ngoài âm nhạc trên YouTube."
            : "Automatically skip sponsor segments, intros, outros, and non-music sections."
        }
      >
        <SettingsToggleRow
          label={isVi ? "Bật SponsorBlock" : "Enable SponsorBlock"}
          checked={sponsorBlockEnabled}
          onChange={setSponsorBlockEnabled}
        />

        <CollapsiblePanel open={sponsorBlockEnabled}>
          <div className="space-y-2.5 border-t border-[var(--border-hairline)] px-4 py-3.5">
            <p className="text-[12px] font-medium text-[var(--text-muted)]">
              {isVi ? "Phân đoạn tự động bỏ qua" : "Segments to auto-skip"}
            </p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {ALL_SPONSORBLOCK_CATEGORIES.map((cat) => {
                const active = sponsorBlockCategories.includes(cat);
                const label =
                  SPONSORBLOCK_CATEGORY_LABELS[cat]?.[isVi ? "vi" : "en"] ?? cat;
                return (
                  <label
                    key={cat}
                    className="flex cursor-pointer items-center justify-between gap-3 py-1"
                  >
                    <span
                      className={
                        active
                          ? "text-[13px] font-medium text-[var(--text-primary)]"
                          : "text-[13px] text-[var(--text-secondary)]"
                      }
                    >
                      {label}
                    </span>
                    <CircleCheck
                      size="sm"
                      checked={active}
                      onChange={() => toggleSponsorBlockCategory(cat)}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </CollapsiblePanel>
      </SettingsGroup>
    </div>
  );
}
