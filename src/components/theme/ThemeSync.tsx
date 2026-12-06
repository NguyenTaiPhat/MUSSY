"use client";

import { useEffect } from "react";
import { setArtworkLowResCap } from "@/lib/utils/artwork";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";

export function ThemeSync() {
  const theme = useUIStore((s) => s.theme);
  const hydrateTheme = useUIStore((s) => s.hydrateTheme);
  const language = useLanguageStore((s) => s.language);
  const hydrateLanguage = useLanguageStore((s) => s.hydrateLanguage);
  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const surfaceStyle = useDesktopStore((s) => s.surfaceStyle);
  const surfaceOpacity = useDesktopStore((s) => s.surfaceOpacity);
  const surfaceBlur = useDesktopStore((s) => s.surfaceBlur);
  const motionStyle = useDesktopStore((s) => s.motionStyle);
  const reduceBlur = useDesktopStore((s) => s.reduceBlur);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const lowResArtwork = useDesktopStore((s) => s.lowResArtwork);

  useEffect(() => {
    hydrateLanguage();
    hydrateTheme();
    void useDesktopStore.getState().hydrate();
    if (process.env.NODE_ENV !== "test") {
      try {
        const savedAutoplay = window.localStorage.getItem("mussy:autoplay-enabled");
        if (savedAutoplay === "true" || savedAutoplay === "false") {
          usePlayerStore.getState().setAutoplayEnabled(savedAutoplay === "true");
        }
      } catch {
        // Ignore storage errors
      }
    }
  }, [hydrateLanguage, hydrateTheme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-bg-mode", backgroundMode);
    root.setAttribute("data-surface-style", surfaceStyle);
    root.setAttribute("data-motion-style", reduceMotion ? "minimal" : motionStyle);
    root.style.setProperty(
      "--surface-opacity",
      (Math.max(15, Math.min(100, surfaceOpacity)) / 100).toFixed(2),
    );
    root.style.setProperty(
      "--surface-blur",
      reduceBlur ? "0px" : `${Math.max(0, Math.min(32, surfaceBlur))}px`,
    );
    if (reduceBlur) {
      root.setAttribute("data-reduce-blur", "true");
    } else {
      root.removeAttribute("data-reduce-blur");
    }
    if (reduceMotion) {
      root.setAttribute("data-reduce-motion", "true");
    } else {
      root.removeAttribute("data-reduce-motion");
    }
    setArtworkLowResCap(lowResArtwork);
  }, [
    backgroundMode,
    lowResArtwork,
    motionStyle,
    reduceBlur,
    reduceMotion,
    surfaceBlur,
    surfaceOpacity,
    surfaceStyle,
  ]);

  useEffect(() => {
    const handleDragStart = (event: DragEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-allow-drag="true"]')) return;
      if (target.closest("img, a, svg")) {
        event.preventDefault();
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof HTMLImageElement) {
        event.preventDefault();
      }
    };

    // Global mouse click-and-drag scrolling for horizontal carousels (touch stays native)
    let activeScroller: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let didDrag = false;
    let suppressClickUntil = 0;
    let momentumRaf: number | null = null;

    const findHorizontalScroller = (startEl: Element | null): HTMLElement | null => {
      let el: HTMLElement | null =
        startEl instanceof HTMLElement ? startEl : startEl?.parentElement ?? null;
      while (el && el !== document.body && el !== document.documentElement) {
        const style = window.getComputedStyle(el);
        if (
          (style.overflowX === "auto" || style.overflowX === "scroll") &&
          el.scrollWidth > el.clientWidth + 4
        ) {
          return el;
        }
        el = el.parentElement;
      }
      return null;
    };

    const stopMomentum = () => {
      if (momentumRaf !== null) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, [contenteditable='true']")) {
        return;
      }
      const scroller = findHorizontalScroller(target);
      if (!scroller) return;

      stopMomentum();
      activeScroller = scroller;
      startX = event.clientX;
      lastX = event.clientX;
      lastTime = performance.now();
      startScrollLeft = scroller.scrollLeft;
      velocity = 0;
      didDrag = false;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!activeScroller) return;
      const dx = event.clientX - startX;
      if (!didDrag && Math.abs(dx) > 6) {
        didDrag = true;
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
      }
      if (!didDrag) return;

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      velocity = (event.clientX - lastX) / dt;
      lastX = event.clientX;
      lastTime = now;

      activeScroller.scrollLeft = startScrollLeft - dx;
    };

    const finishDrag = () => {
      if (!activeScroller) return;
      const scroller = activeScroller;
      activeScroller = null;

      if (didDrag) {
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
        suppressClickUntil = performance.now() + 220;

        // Smooth inertial coast after mouse release
        let v = velocity * 16;
        const step = () => {
          if (Math.abs(v) < 0.4) {
            momentumRaf = null;
            return;
          }
          scroller.scrollLeft -= v;
          v *= 0.92;
          momentumRaf = requestAnimationFrame(step);
        };
        if (Math.abs(v) > 1.2) {
          momentumRaf = requestAnimationFrame(step);
        }
      }
      didDrag = false;
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    document.addEventListener("click", handleClickCapture, true);
    return () => {
      stopMomentum();
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      document.removeEventListener("click", handleClickCapture, true);
    };
  }, []);

  return null;
}
