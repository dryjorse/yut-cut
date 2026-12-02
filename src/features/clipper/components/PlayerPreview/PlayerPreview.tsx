import { Lock, Pause, Play } from "lucide-react";
import type { RefObject } from "react";
import { formatTime } from "@/shared/lib/time";
import { Button, Spinner } from "@/shared/ui";
import { useRangeLock } from "../../model/use-range-lock";
import type { YoutubePlayerControls } from "../../model/use-youtube-player";

export interface PlayerPreviewProps {
  containerRef: RefObject<HTMLDivElement | null>;
  player: YoutubePlayerControls;
  duration: number | null;
  start: number | null;
  end: number | null;
  /** Ограничить плеер выбранным фрагментом. */
  locked: boolean;
  onLockedChange: (locked: boolean) => void;
}

export function PlayerPreview({
  containerRef,
  player,
  duration,
  start,
  end,
  locked,
  onLockedChange,
}: PlayerPreviewProps) {
  const validRange = start !== null && end !== null && end > start;
  const lockedRange = locked && validRange ? { start, end } : null;
  const lock = useRangeLock(player, lockedRange);

  const hasOverview = duration !== null && duration > 0 && validRange;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-video overflow-hidden rounded-panel border border-line bg-black shadow-2xl shadow-black/50">
        <div ref={containerRef} className="absolute inset-0" />
        {!player.ready && (
          <div className="absolute inset-0 grid place-items-center text-control text-fg-muted">
            {player.failed ? (
              "Плеер не загрузился — время можно ввести вручную"
            ) : (
              <Spinner className="size-6" label="Загружаю плеер" />
            )}
          </div>
        )}
        {/* Закрывает родные контролы YouTube: перемотка — только нашей полосой. */}
        {lockedRange && player.ready && (
          <button
            type="button"
            aria-label={lock.playing ? "Пауза" : "Играть фрагмент"}
            onClick={lock.toggle}
            className="absolute inset-0 z-10 cursor-pointer"
          />
        )}
      </div>

      {lockedRange && (
        <div className="flex items-center gap-3 rounded-field border border-line bg-surface px-3 py-2">
          <Button
            variant="secondary"
            size="icon"
            aria-label={lock.playing ? "Пауза" : "Играть фрагмент"}
            disabled={!player.ready}
            onClick={lock.toggle}
          >
            {lock.playing ? (
              <Pause className="size-4" aria-hidden />
            ) : (
              <Play className="size-4" aria-hidden />
            )}
          </Button>
          <input
            type="range"
            aria-label="Положение внутри фрагмента"
            className="h-6 min-w-0 flex-1 cursor-pointer accent-brand disabled:cursor-not-allowed"
            min={0}
            max={lockedRange.end - lockedRange.start}
            step={0.1}
            disabled={!player.ready}
            value={Math.min(
              Math.max(lock.position - lockedRange.start, 0),
              lockedRange.end - lockedRange.start,
            )}
            onChange={(event) => lock.seekWithin(Number(event.target.value))}
          />
          <span className="font-mono text-2xs whitespace-nowrap text-fg-muted">
            <span className="text-fg">
              {formatTime(Math.max(0, lock.position - lockedRange.start))}
            </span>{" "}
            / {formatTime(lockedRange.end - lockedRange.start)}
          </span>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-2.5 text-control select-none">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand"
          checked={locked}
          onChange={(event) => onLockedChange(event.target.checked)}
        />
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 font-medium">
            <Lock className="size-3.5 text-fg-muted" aria-hidden />
            Плеер только внутри фрагмента
          </span>
          <span className="text-2xs text-fg-muted">
            {locked
              ? "Перемотка за начало и конец заблокирована. Чтобы искать момент во всём ролике, снимите галочку."
              : "Плеер свободный: смотрите весь ролик и берите время кнопкой ⌖."}
          </span>
        </span>
      </label>

      {hasOverview && (
        <div className="flex flex-col gap-1.5" aria-hidden>
          <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-raised">
            <div
              className="absolute inset-y-0 rounded-full bg-brand transition-all"
              style={{
                insetInlineStart: `${(start / duration) * 100}%`,
                // Минимальная видимая ширина, чтобы 2 секунды из часа не пропали.
                inlineSize: `max(4px, ${((Math.min(end, duration) - start) / duration) * 100}%)`,
              }}
            />
          </div>
          <div className="flex justify-between font-mono text-2xs text-fg-muted">
            <span>0:00</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
