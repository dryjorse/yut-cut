import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useRef,
  useState,
} from "react";
import { cn } from "@/shared/lib/cn";
import { clampPanel, type PanelLimits } from "../../model/panel-layout";

const KEY_STEP = 16;
const KEY_STEP_LARGE = 64;

export interface SplitterProps {
  label: string;
  orientation: "vertical" | "horizontal";
  direction: 1 | -1;
  value: number;
  limits: PanelLimits;
  containerRef: RefObject<HTMLElement | null>;
  onChange: (value: number) => void;
}

interface DragStart {
  pointer: number;
  value: number;
}

export function Splitter({
  label,
  orientation,
  direction,
  value,
  limits,
  containerRef,
  onChange,
}: SplitterProps) {
  const vertical = orientation === "vertical";
  const startRef = useRef<DragStart | null>(null);
  const [dragging, setDragging] = useState(false);

  const containerSize = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return Number.POSITIVE_INFINITY;
    return vertical ? rect.width : rect.height;
  };
  const commit = (next: number) =>
    onChange(clampPanel(next, limits, containerSize()));
  const pointerPos = (event: PointerEvent) =>
    vertical ? event.clientX : event.clientY;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    startRef.current = {
      pointer: pointerPos(event),
      value: clampPanel(value, limits, containerSize()),
    };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start) return;
    commit(start.value + direction * (pointerPos(event) - start.pointer));
  };

  const endDrag = () => {
    startRef.current = null;
    setDragging(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const decrease = vertical ? "ArrowLeft" : "ArrowUp";
    const increase = vertical ? "ArrowRight" : "ArrowDown";
    if (event.key !== decrease && event.key !== increase) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const sign = event.key === increase ? 1 : -1;
    commit(
      clampPanel(value, limits, containerSize()) + sign * direction * step,
    );
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuenow={value}
      aria-valuemin={limits.min}
      title={`${label}. Двойной щелчок — исходный размер`}
      data-dragging={dragging || undefined}
      className={cn(
        "relative z-30 shrink-0 touch-none select-none focus-visible:outline-hidden",
        "after:absolute after:transition-colors hover:after:bg-brand focus-visible:after:bg-brand data-dragging:after:bg-brand",
        vertical
          ? "-mx-1 w-2 cursor-col-resize after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2"
          : "-my-1 h-2 cursor-row-resize after:inset-x-0 after:top-1/2 after:h-0.5 after:-translate-y-1/2",
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => commit(limits.default)}
      onKeyDown={onKeyDown}
    />
  );
}
