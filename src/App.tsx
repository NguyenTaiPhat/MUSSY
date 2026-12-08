import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { ThemeSync } from "@/components/theme/ThemeSync";

// Isolate Widget, Mini Lyrics, and Main App into separate chunks so floating overlays
// never pull the main player shell, catalog, or settings into their WebView2 heap.
const MainDesktopApp = lazy(() =>
  import("@/components/desktop/MainDesktopApp").then((m) => ({
    default: m.MainDesktopApp,
  })),
);
const MiniLyricsPage = lazy(() =>
  import("@/pages/MiniLyricsPage").then((m) => ({ default: m.MiniLyricsPage })),
);
const WidgetPage = lazy(() =>
  import("@/pages/WidgetPage").then((m) => ({ default: m.WidgetPage })),
);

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

export function App() {
  return (
    <HashRouter>
      <NativeContextGuard />
      <ThemeSync />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/widget" element={<WidgetPage />} />
          <Route path="/mini-lyrics" element={<MiniLyricsPage />} />
          <Route path="/*" element={<MainDesktopApp />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
