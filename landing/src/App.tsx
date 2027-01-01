import { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { ChangelogTimeline } from "@/components/changelog/ChangelogTimeline";
import { UpdatesSpotlight } from "@/components/changelog/UpdatesSpotlight";
import {
  DownloadGuideToast,
  type ActiveDownloadInfo,
} from "@/components/download/DownloadGuideToast";
import { DownloadHub } from "@/components/download/DownloadHub";
import {
  InstallGuide,
  type InstallGuidePlatform,
} from "@/components/download/InstallGuide";
import { HeroSection } from "@/components/hero/HeroSection";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FeatureShowcase } from "@/components/showcase/FeatureShowcase";
import { VietQrModal } from "@/components/support/VietQrModal";
import { ScreenshotLightbox } from "@/components/ui/ScreenshotLightbox";
import { ScrollProgressRail } from "@/components/ui/ScrollProgressRail";
import type { AppScreenId } from "@/data/app-screens";
import { ANDROID_LATEST_RELEASE } from "@/data/releases-fallback";
import { LanguageProvider } from "@/hooks/useLanguage";
import { useReleases } from "@/hooks/useReleases";
import { ThemeProvider } from "@/hooks/useTheme";
import { triggerDirectDownload } from "@/lib/github-releases";
import type { ReleaseAsset, ReleaseEntry } from "@/types/release";

function LandingShell() {
  const { releases, latest, source } = useReleases();
  const [activeDownload, setActiveDownload] = useState<ActiveDownloadInfo | null>(null);
  const [installGuidePlatform, setInstallGuidePlatform] =
    useState<InstallGuidePlatform>(() =>
      typeof navigator !== "undefined" && /android/i.test(navigator.userAgent)
        ? "android"
        : "windows",
    );
  const [supportOpen, setSupportOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    id: AppScreenId | null;
    forceLightHome?: boolean;
  }>({ id: null });

  const handleDownloadAsset = useCallback((release: ReleaseEntry, asset: ReleaseAsset) => {
    triggerDirectDownload(asset.url, asset.name);
    setActiveDownload({
      filename: asset.name,
      versionTag: release.tag,
      url: asset.url,
      releasePageUrl: release.htmlUrl,
      format: asset.format,
    });
  }, []);

  const handleQuickDownload = useCallback(() => {
    const asset = latest.assets.exe ?? latest.assets.msi;
    if (asset) {
      handleDownloadAsset(latest, asset);
    }
  }, [handleDownloadAsset, latest]);

  const handleDownloadAndroidApk = useCallback(() => {
    const asset = ANDROID_LATEST_RELEASE.asset;
    triggerDirectDownload(asset.url, asset.name);
    setActiveDownload({
      filename: asset.name,
      versionTag: `Android ${ANDROID_LATEST_RELEASE.tag}`,
      url: asset.url,
      releasePageUrl: ANDROID_LATEST_RELEASE.htmlUrl,
      format: "apk",
    });
  }, []);

  const handleOpenLightbox = useCallback((id: AppScreenId, isLightHome?: boolean) => {
    setLightboxState({ id, forceLightHome: isLightHome });
  }, []);

  useEffect(() => {
    if (!activeDownload) return;
    const timer = window.setTimeout(() => setActiveDownload(null), 12000);
    return () => window.clearTimeout(timer);
  }, [activeDownload]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ScrollProgressRail />
      <Navbar latestTag={latest.tag} onQuickDownload={handleQuickDownload} />

      <main>
        <HeroSection
          latest={latest}
          onDownloadWindowsExe={handleQuickDownload}
          onDownloadAndroidApk={handleDownloadAndroidApk}
          onOpenLightbox={handleOpenLightbox}
        />
        <FeatureShowcase
          onOpenLightbox={handleOpenLightbox}
          onDownloadAndroidApk={handleDownloadAndroidApk}
        />
        <DownloadHub
          latest={latest}
          source={source}
          onDownloadAsset={handleDownloadAsset}
          onDownloadAndroidApk={handleDownloadAndroidApk}
          onOpenInstallGuide={setInstallGuidePlatform}
        />
        <InstallGuide
          platform={installGuidePlatform}
          onPlatformChange={setInstallGuidePlatform}
          latest={latest}
          onDownloadAsset={handleDownloadAsset}
          onDownloadAndroidApk={handleDownloadAndroidApk}
        />
        <UpdatesSpotlight latest={latest} onDownloadAsset={handleDownloadAsset} />
        <ChangelogTimeline
          releases={releases}
          onDownloadAsset={handleDownloadAsset}
        />
      </main>

      <Footer latestTag={latest.tag} onOpenSupport={() => setSupportOpen(true)} />

      <DownloadGuideToast
        download={activeDownload}
        onDismiss={() => setActiveDownload(null)}
        onOpenInstallGuide={setInstallGuidePlatform}
      />

      <ScreenshotLightbox
        activeScreenId={lightboxState.id}
        forceLightHome={lightboxState.forceLightHome}
        onSelectScreen={(id) => setLightboxState({ id })}
        onClose={() => setLightboxState({ id: null })}
      />

      <VietQrModal open={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <LanguageProvider>
          <LandingShell />
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
