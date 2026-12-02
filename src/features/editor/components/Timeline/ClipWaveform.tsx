import { useEffect, useRef } from "react";
import { cn } from "@/shared/lib/cn";
import { useWaveform } from "./use-waveform";

export interface ClipWaveformProps {
  mediaId: string;
  rate: number;
  /** Отрезок исходника, секунды. */
  from: number;
  duration: number;
  zoom: number;
  className?: string;
}

/** Канвас ограничен по ширине: при сильном зуме он растягивается CSS. */
const MAX_CANVAS = 4096;

export function ClipWaveform({
  mediaId,
  rate,
  from,
  duration,
  zoom,
  className,
}: ClipWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const peaks = useWaveform(mediaId);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !peaks) return;
    const width = Math.max(
      1,
      Math.min(MAX_CANVAS, Math.round(duration * zoom)),
    );
    const height = canvas.clientHeight || 32;
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = getComputedStyle(canvas).color;
    const secondsPerPx = duration / width;
    for (let x = 0; x < width; x++) {
      const a = Math.floor((from + x * secondsPerPx) * rate);
      const b = Math.max(
        a + 1,
        Math.floor((from + (x + 1) * secondsPerPx) * rate),
      );
      let peak = 0;
      for (let i = a; i < b && i < peaks.length; i++)
        peak = Math.max(peak, peaks[i] ?? 0);
      // Корень — тихие места остаются видимыми.
      const h = Math.max(1, Math.sqrt(peak / 255) * height);
      ctx.fillRect(x, (height - h) / 2, 1, h);
    }
  }, [peaks, from, duration, zoom, rate]);

  return (
    <canvas
      ref={canvasRef}
      className={cn("block h-full w-full text-clip-wave", className)}
      aria-hidden
    />
  );
}
