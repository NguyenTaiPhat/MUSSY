import { Suspense, useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AlbumView } from "@/components/catalog/AlbumView";
import { ArtistView } from "@/components/catalog/ArtistView";
import { ImportLinkView } from "@/components/catalog/ImportLinkView";
import { LibraryView } from "@/components/catalog/LibraryView";
import { SearchExperience } from "@/components/catalog/SearchExperience";
import { AppLaunchSplash } from "@/components/desktop/AppLaunchSplash";
import { DesktopSyncBridge } from "@/components/desktop/DesktopSyncBridge";
import { TitleBar } from "@/components/desktop/TitleBar";
import { UpdateBanner } from "@/components/desktop/UpdateBanner";
import { AppShell } from "@/components/layout/AppShell";
import { PlayerDock } from "@/components/layout/PlayerDock";
import { AudioEngineProvider } from "@/components/player/AudioEngineProvider";
import { TrackContextMenu } from "@/components/player/TrackContextMenu";
import { AmbientTrackBackdrop } from "@/components/theme/AmbientTrackBackdrop";
import { ThemeSync } from "@/components/theme/ThemeSync";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { VIETNAMESE_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { useParams } from "@/lib/router";
import { DesktopSettingsPage } from "@/pages/DesktopSettingsPage";
import { SupportCard } from "@/components/desktop/SupportCard";
import { ExplorePage } from "@/pages/ExplorePage";
import { HomePage } from "@/pages/HomePage";
import { LikedPage } from "@/pages/LikedPage";
import { MiniLyricsPage } from "@/pages/MiniLyricsPage";
import { RecapPage } from "@/pages/RecapPage";
import { WidgetPage } from "@/pages/WidgetPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const scroller = document.querySelector<HTMLElement>('[data-app-scroll="true"]');
    if (scroller) {
      scroller.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [pathname]);
  return null;
}

function ArtistRouteWrapper() {
  const { id } = useParams();
  return <ArtistView artistId={id ?? ""} />;
}

function AlbumRouteWrapper() {
  const { id } = useParams();
  return <AlbumView albumId={id ?? ""} />;
}

function NativeContextGuard() {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, [contenteditable="true"], .select-text',
        )
      ) {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);
  return null;
}

function MainDesktopApp() {
  return (
    <ToastProvider>
      <ScrollToTop />
      <AppLaunchSplash />
      <div className="relative flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-[var(--bg-canvas)]">
        <AmbientTrackBackdrop />
        <div className="relative z-10 flex min-h-dvh w-full flex-col">
          <TitleBar />
          <AppShell>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route
                  path="/search"
                  element={
                    <SearchExperience localTracks={VIETNAMESE_CURATED_TRACKS} />
                  }
                />
                <Route path="/library" element={<LibraryView />} />
                <Route path="/liked" element={<LikedPage />} />
                <Route path="/recap" element={<RecapPage />} />
                <Route path="/import" element={<ImportLinkView />} />
                <Route path="/artist/:id" element={<ArtistRouteWrapper />} />
                <Route path="/album/:id" element={<AlbumRouteWrapper />} />
                <Route path="/albums/:id" element={<AlbumRouteWrapper />} />
                <Route path="/settings" element={<DesktopSettingsPage />} />
                <Route
                  path="/settings/account"
                  element={<DesktopSettingsPage />}
                />
                <Route
                  path="/settings/profile"
                  element={<DesktopSettingsPage />}
                />
                <Route
                  path="/support"
                  element={
                    <div className="mx-auto max-w-3xl pb-10">
                      <SupportCard />
                    </div>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AppShell>
        </div>
        <DesktopSyncBridge />
        <UpdateBanner />
        <AudioEngineProvider />
        <PlayerDock />
        <TrackContextMenu />
      </div>
    </ToastProvider>
  );
}

export function App() {
  return (
    <HashRouter>
      <NativeContextGuard />
      <ThemeSync />
      <Routes>
        <Route path="/widget" element={<WidgetPage />} />
        <Route path="/mini-lyrics" element={<MiniLyricsPage />} />
        <Route path="/*" element={<MainDesktopApp />} />
      </Routes>
    </HashRouter>
  );
}
