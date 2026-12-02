import { Crosshair } from "lucide-react";
import type { KeyboardEvent } from "react";
import { formatTime, parseTime } from "@/shared/lib/time";
import { Button, Field, TextInput } from "@/shared/ui";

export interface TimeFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  /** Взять текущее время из плеера; без обработчика кнопки нет. */
  onCapture?: () => void;
  captureLabel: string;
}

/** ↑/↓ — ±1 с, с Shift — ±10 с, с Alt — ±0,1 с. */
function stepFor(event: KeyboardEvent) {
  if (event.shiftKey) return 10;
  if (event.altKey) return 0.1;
  return 1;
}

export function TimeField({
  label,
  value,
  onChange,
  error,
  onCapture,
  captureLabel,
}: TimeFieldProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const current = parseTime(value) ?? 0;
    const delta = stepFor(event) * (event.key === "ArrowUp" ? 1 : -1);
    event.preventDefault();
    onChange(formatTime(Math.max(0, current + delta)));
  };

  return (
    <Field label={label} error={error}>
      {(control) => (
        <TextInput
          {...control}
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="0:00"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          className="font-mono"
          endAdornment={
            onCapture && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={captureLabel}
                title={captureLabel}
                onClick={onCapture}
              >
                <Crosshair className="size-4" aria-hidden />
              </Button>
            )
          }
        />
      )}
    </Field>
  );
}
