import type { PointerEvent } from "react";
import { formatTime } from "@/shared/lib/time";
import { getEditor } from "../../model/editor-store";
import { timeAtClientX } from "../../model/timeline-drag";
import { clampToLanes, startEdgeScroll } from "../../model/timeline-scroll";

const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];

/** Шаг подписей: не теснее 80 px. */
const majorStep = (zoom: number) => STEPS.find((s) => s * zoom >= 80) ?? 3600;

export function TimelineRuler({
  zoom,
  seconds,
}: {
  zoom: number;
  seconds: number;
}) {
  const step = majorStep(zoom);
  const count = Math.min(2000, Math.ceil(seconds / step) + 1);

  const scrub = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    const seek = (x: number) => {
      const t = timeAtClientX(clampToLanes(x));
      if (t !== null) getEditor().setPlayhead(t);
    };
    seek(event.clientX);
    // Курсор у края — таймлайн едет, перемотка продолжается.
    const scroll = startEdgeScroll((x) => seek(x));
    const onMove = (e: globalThis.PointerEvent) => {
      scroll.move(e.clientX, e.clientY);
      seek(e.clientX);
    };
    const onUp = () => {
      scroll.stop();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
  };

  return (
    <div
      className="relative h-7 flex-1 cursor-pointer touch-none border-b border-line bg-surface select-none"
      onPointerDown={scrub}
      style={{
        backgroundImage:
          "linear-gradient(to right, var(--color-line) 1px, transparent 1px)",
        backgroundSize: `${(step * zoom) / 5}px 30%`,
        backgroundRepeat: "repeat-x",
        backgroundPosition: "0 100%",
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="absolute top-0 h-full border-s border-line-strong ps-1 pt-0.5 font-mono text-2xs text-fg-muted"
          style={{ left: i * step * zoom }}
        >
          {formatTime(i * step)}
        </span>
      ))}
    </div>
  );
}
