import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppLaunchSplash } from "@/components/desktop/AppLaunchSplash";
import { DesktopSyncBridge } from "@/components/desktop/DesktopSyncBridge";
import { TitleBar } from "@/components/desktop/TitleBar";
import { UpdateBanner } from "@/components/desktop/UpdateBanner";
import { AppShell } from "@/components/layout/AppShell";
import { PlayerDock } from "@/components/layout/PlayerDock";
import { AudioEngineProvider } from "@/components/player/AudioEngineProvider";
import { TrackContextMenu } from "@/components/player/TrackContextMenu";
import { AmbientTrackBackdrop } from "@/components/theme/AmbientTrackBackdrop";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastProvider } from "@/components/ui/ToastProvider";
import {
  CHANGELOG_SEEN_STORAGE_KEY,
  CURRENT_APP_VERSION,
} from "@/data/app-version";
import { VIETNAMESE_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { useParams } from "@/lib/router";
import { HomePage } from "@/pages/HomePage";

const LazyChangelogModal = lazy(() =>
  import("@/components/desktop/ChangelogModal").then((m) => ({
    default: m.ChangelogModal,
  })),
);

const AlbumView = lazy(() =>
  import("@/components/catalog/AlbumView").then((m) => ({ default: m.AlbumView })),
);
const ArtistView = lazy(() =>
  import("@/components/catalog/ArtistView").then((m) => ({ default: m.ArtistView })),
);
const ImportLinkView = lazy(() =>
  import("@/components/catalog/ImportLinkView").then((m) => ({
    default: m.ImportLinkView,
  })),
);
const LibraryView = lazy(() =>
  import("@/components/catalog/LibraryView").then((m) => ({ default: m.LibraryView })),
);
const SearchExperience = lazy(() =>
  import("@/components/catalog/SearchExperience").then((m) => ({
    default: m.SearchExperience,
  })),
);
const SupportCard = lazy(() =>
  import("@/components/desktop/SupportCard").then((m) => ({ default: m.SupportCard })),
);
const DesktopSettingsPage = lazy(() =>
  import("@/pages/DesktopSettingsPage").then((m) => ({
    default: m.DesktopSettingsPage,
  })),
);
const ExplorePage = lazy(() =>
  import("@/pages/ExplorePage").then((m) => ({ default: m.ExplorePage })),
);
const LikedPage = lazy(() =>
  import("@/pages/LikedPage").then((m) => ({ default: m.LikedPage })),
);
const RecapPage = lazy(() =>
  import("@/pages/RecapPage").then((m) => ({ default: m.RecapPage })),
);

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

function AutoWhatsNewGate() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    try {
      const seen = localStorage.getItem(CHANGELOG_SEEN_STORAGE_KEY);
      if (seen === CURRENT_APP_VERSION) return;
      const hasPriorInstall =
        Boolean(seen) ||
        Boolean(localStorage.getItem("mussy:desktop-settings:v1"));
      if (hasPriorInstall) {
        setOpen(true);
      } else {
        localStorage.setItem(CHANGELOG_SEEN_STORAGE_KEY, CURRENT_APP_VERSION);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  if (!open) return null;

  return (
    <Suspense fallback={null}>
      <LazyChangelogModal
        open={open}
        justUpdated
        onClose={() => {
          setOpen(false);
          try {
            localStorage.setItem(
              CHANGELOG_SEEN_STORAGE_KEY,
              CURRENT_APP_VERSION,
            );
          } catch {
            // Ignore storage errors
          }
        }}
      />
    </Suspense>
  );
}

export function MainDesktopApp() {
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
        <AutoWhatsNewGate />
        <AudioEngineProvider />
        <PlayerDock />
        <TrackContextMenu />
      </div>
    </ToastProvider>
  );
}
