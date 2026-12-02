import { useId } from "react";
import { cn } from "@/shared/lib/cn";

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Подпись значения справа. */
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
}

/** Ползунок с подписью и значением; цвет — accent-color из токена. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  disabled,
  className,
}: SliderProps) {
  const id = useId();
  const clamped = Math.min(max, Math.max(min, value));
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-2xs text-fg-muted">
          {label}
        </label>
        <span className="font-mono text-2xs text-fg">
          {format ? format(clamped) : clamped}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-5 w-full cursor-pointer accent-brand disabled:cursor-not-allowed disabled:opacity-40"
      />
    </div>
  );
}
