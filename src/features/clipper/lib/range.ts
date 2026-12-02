import { MAX_CLIP_SECONDS, MIN_CLIP_SECONDS } from "@/shared/api";
import { formatDuration, formatTime, parseTime } from "@/shared/lib/time";

export interface RangeCheck {
  start: number | null;
  end: number | null;
  startError: string | null;
  endError: string | null;
  /** Длина фрагмента, если оба конца валидны. */
  length: number | null;
}

const BAD_FORMAT = "Не понял время. Примеры: 1:23, 83, 1h2m3s";
/** Допуск на округление длительности у YouTube. */
const DURATION_SLACK = 0.5;

/**
 * Проверяет интервал. Пустые поля считаются ошибкой только при `strict`
 * (после попытки отправки), чтобы не ругаться на нетронутую форму.
 */
export function checkRange(
  startText: string,
  endText: string,
  duration: number | null,
  strict: boolean,
): RangeCheck {
  const start = parseTime(startText);
  const end = parseTime(endText);
  let startError: string | null = null;
  let endError: string | null = null;

  if (start === null) {
    startError = startText.trim()
      ? BAD_FORMAT
      : strict
        ? "Укажите начало"
        : null;
  } else if (duration !== null && start >= duration) {
    startError = `Ролик длится ${formatTime(duration)}`;
  }

  if (end === null) {
    endError = endText.trim() ? BAD_FORMAT : strict ? "Укажите конец" : null;
  } else if (duration !== null && end > duration + DURATION_SLACK) {
    endError = `Ролик длится ${formatTime(duration)}`;
  } else if (start !== null && end - start < MIN_CLIP_SECONDS) {
    endError = "Конец должен быть позже начала";
  } else if (start !== null && end - start > MAX_CLIP_SECONDS) {
    endError = `Не длиннее ${formatDuration(MAX_CLIP_SECONDS)}`;
  }

  const valid = start !== null && end !== null && !startError && !endError;
  return {
    start,
    end,
    startError,
    endError,
    length: valid ? end - start : null,
  };
}
