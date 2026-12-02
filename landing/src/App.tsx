import { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { ChangelogTimeline } from "@/components/changelog/ChangelogTimeline";
import { UpdatesSpotlight } from "@/components/changelog/UpdatesSpotlight";
import {
  DownloadGuideToast,
  type ActiveDownloadInfo,
} from "@/components/download/DownloadGuideToast";
import { DownloadHub } from "@/components/download/DownloadHub";
import { HeroSection } from "@/components/hero/HeroSection";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FeaturePlayground } from "@/components/playground/FeaturePlayground";
import { VietQrModal } from "@/components/support/VietQrModal";
import { ScrollProgressRail } from "@/components/ui/ScrollProgressRail";
import { DemoPlayerProvider } from "@/hooks/useDemoPlayer";
import { LanguageProvider } from "@/hooks/useLanguage";
import { useReleases } from "@/hooks/useReleases";
import { ThemeProvider } from "@/hooks/useTheme";
import { triggerDirectDownload } from "@/lib/github-releases";
import type { ReleaseAsset, ReleaseEntry } from "@/types/release";

function LandingShell() {
  const { releases, latest, source } = useReleases();
  const [activeDownload, setActiveDownload] = useState<ActiveDownloadInfo | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);

  const handleDownloadAsset = useCallback((release: ReleaseEntry, asset: ReleaseAsset) => {
    triggerDirectDownload(asset.url, asset.name);
    setActiveDownload({
      filename: asset.name,
      versionTag: release.tag,
      url: asset.url,
      releasePageUrl: release.htmlUrl,
    });
  }, []);

  const handleQuickDownload = useCallback(() => {
    const asset = latest.assets.exe ?? latest.assets.msi;
    if (asset) {
      handleDownloadAsset(latest, asset);
    }
  }, [handleDownloadAsset, latest]);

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
        <HeroSection latest={latest} onDownloadWindowsExe={handleQuickDownload} />
        <FeaturePlayground />
        <DownloadHub
          latest={latest}
          source={source}
          onDownloadAsset={handleDownloadAsset}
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
          <DemoPlayerProvider>
            <LandingShell />
          </DemoPlayerProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
