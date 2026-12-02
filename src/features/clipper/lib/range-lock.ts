/** Что сделать с плеером, чтобы удержать его внутри фрагмента. */
export type LockAction = "none" | "seek-to-start" | "pause-at-end";

/** Допуск на неточность getCurrentTime() и ключевые кадры при перемотке. */
const TOLERANCE = 0.25;

/**
 * Решает, как вернуть плеер в границы [start, end].
 * - раньше начала → на начало;
 * - дошёл до конца во время проигрывания → пауза на конце;
 * - стоит на паузе заметно за концом (конец сдвинули в поле) → на начало.
 */
export function lockAction(
  time: number,
  start: number,
  end: number,
  playing: boolean,
): LockAction {
  if (time < start - TOLERANCE) return "seek-to-start";
  if (playing) return time >= end ? "pause-at-end" : "none";
  return time > end + TOLERANCE ? "seek-to-start" : "none";
}
