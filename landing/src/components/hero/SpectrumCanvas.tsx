import { useEffect, useRef, type MutableRefObject } from "react";
import { useReducedMotion } from "framer-motion";

interface SpectrumCanvasProps {
  isPlaying: boolean;
  accentHex: string;
  analyserRef: MutableRefObject<AnalyserNode | null>;
  className?: string;
}

export function SpectrumCanvas({
  isPlaying,
  accentHex,
  analyserRef,
  className = "",
}: SpectrumCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const barCount = 28;
    const dataArray = new Uint8Array(32);
    const smoothed = new Float32Array(barCount);

    const draw = (time: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetW = Math.round(rect.width * dpr);
        const targetH = Math.round(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const analyser = analyserRef.current;
        let hasLiveData = false;
        if (isPlaying && analyser && !prefersReduced) {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i += 1) sum += dataArray[i]!;
          hasLiveData = sum > 20;
        }

        const gap = 3;
        const barW = Math.max(2, (rect.width - gap * (barCount - 1)) / barCount);

        for (let i = 0; i < barCount; i += 1) {
          const normIndex = i / (barCount - 1);
          const centerBell = Math.sin(normIndex * Math.PI);
          let targetLevel: number;

          if (prefersReduced) {
            targetLevel = 0.22 + centerBell * 0.42;
          } else if (hasLiveData) {
            const bin = Math.min(dataArray.length - 1, Math.floor(normIndex * 22) + 1);
            targetLevel = Math.max(0.12, (dataArray[bin]! / 255) * 0.92 + 0.08);
          } else if (isPlaying) {
            const wave1 = Math.sin(time * 0.0052 + i * 0.55);
            const wave2 = Math.cos(time * 0.0085 - i * 0.38);
            targetLevel = 0.22 + centerBell * (0.38 + 0.26 * ((wave1 + wave2) * 0.5 + 0.5));
          } else {
            const breath = Math.sin(time * 0.0018 + i * 0.42) * 0.07;
            targetLevel = 0.14 + centerBell * 0.22 + breath;
          }

          smoothed[i] = smoothed[i]! + (targetLevel - smoothed[i]!) * 0.18;
          const barH = Math.max(3, smoothed[i]! * rect.height);
          const x = i * (barW + gap);
          const y = rect.height - barH;

          ctx.fillStyle = accentHex;
          ctx.globalAlpha = isPlaying ? 0.55 + smoothed[i]! * 0.45 : 0.34 + centerBell * 0.22;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, Math.min(barW / 2, 3));
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [accentHex, analyserRef, isPlaying, prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
    />
  );
}
