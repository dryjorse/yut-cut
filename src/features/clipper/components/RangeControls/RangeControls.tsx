import { Play, Square } from "lucide-react";
import { formatDuration, formatTime } from "@/shared/lib/time";
import { Button } from "@/shared/ui";
import type { RangeCheck } from "../../lib/range";
import type { YoutubePlayerControls } from "../../model/use-youtube-player";
import { TimeField } from "../TimeField/TimeField";

const QUICK_LENGTHS = [5, 10, 30, 60] as const;

export interface RangeControlsProps {
  startText: string;
  endText: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  range: RangeCheck;
  duration: number | null;
  player: YoutubePlayerControls;
}

export function RangeControls({
  startText,
  endText,
  onStartChange,
  onEndChange,
  range,
  duration,
  player,
}: RangeControlsProps) {
  const clamp = (seconds: number) =>
    duration === null ? seconds : Math.min(seconds, duration);

  const captureStart = () => {
    const now = player.getCurrentTime();
    if (now === null) return;
    onStartChange(formatTime(now));
    // Если конец оказался раньше нового начала — сдвигаем на 10 секунд вперёд.
    if (range.end === null || range.end <= now) {
      onEndChange(formatTime(clamp(now + 10)));
    }
  };

  const captureEnd = () => {
    const now = player.getCurrentTime();
    if (now !== null) onEndChange(formatTime(now));
  };

  const setLength = (seconds: number) => {
    if (range.start === null) return;
    onEndChange(formatTime(clamp(range.start + seconds)));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <TimeField
          label="Начало"
          value={startText}
          onChange={onStartChange}
          error={range.startError}
          onCapture={player.ready ? captureStart : undefined}
          captureLabel="Взять начало из плеера"
        />
        <TimeField
          label="Конец"
          value={endText}
          onChange={onEndChange}
          error={range.endError}
          onCapture={player.ready ? captureEnd : undefined}
          captureLabel="Взять конец из плеера"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-2xs text-fg-muted">Длина</span>
        {QUICK_LENGTHS.map((seconds) => (
          <Button
            key={seconds}
            variant="secondary"
            size="sm"
            disabled={range.start === null}
            aria-pressed={range.length === seconds}
            className="font-mono aria-pressed:border-brand aria-pressed:text-brand"
            onClick={() => setLength(seconds)}
          >
            {seconds < 60 ? `${seconds} с` : `${seconds / 60} мин`}
          </Button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-field border border-line bg-canvas px-3 py-2">
        <div className="flex flex-col">
          <span className="text-2xs text-fg-muted">Фрагмент</span>
          <span className="font-mono text-sm font-semibold">
            {range.length !== null && range.start !== null && range.end !== null
              ? `${formatTime(range.start)} → ${formatTime(range.end)} · ${formatDuration(range.length)}`
              : "—"}
          </span>
        </div>
        {player.rangePlaying ? (
          <Button variant="secondary" size="sm" onClick={player.stopRange}>
            <Square className="size-3.5" aria-hidden />
            Стоп
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            disabled={!player.ready || range.length === null}
            onClick={() => {
              if (range.start !== null && range.end !== null)
                player.playRange(range.start, range.end);
            }}
          >
            <Play className="size-3.5" aria-hidden />
            Посмотреть
          </Button>
        )}
      </div>

      <p className="text-2xs text-fg-muted">
        Форматы: 1:23:45, 83, 1h2m3s. В поле ↑/↓ — ±1 с, Shift — ±10 с.
      </p>
    </div>
  );
}
