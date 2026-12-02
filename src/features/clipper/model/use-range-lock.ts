import { useCallback, useEffect, useRef, useState } from "react";
import { lockAction } from "../lib/range-lock";
import type { YoutubePlayerControls } from "./use-youtube-player";

export interface LockedRange {
  start: number;
  end: number;
}

const POLL_MS = 100;
/** После ручной перемотки не перезаписываем положение — плеер отвечает с задержкой. */
const SEEK_SETTLE_MS = 400;

/**
 * Держит плеер внутри `range`: возвращает на границы, если время ушло за них,
 * и отдаёт положение/состояние для собственной полосы управления.
 * При `range === null` ничего не делает — плеер свободный.
 */
export function useRangeLock(
  player: YoutubePlayerControls,
  range: LockedRange | null,
) {
  const { ready, getCurrentTime, isPlaying, seekTo, play, pause } = player;
  const start = range?.start ?? null;
  const end = range?.end ?? null;

  const [position, setPosition] = useState(start ?? 0);
  const [playing, setPlaying] = useState(false);
  const settleUntil = useRef(0);

  useEffect(() => {
    if (!ready || start === null || end === null) return;

    const id = window.setInterval(() => {
      const time = getCurrentTime();
      if (time === null) return;
      const nowPlaying = isPlaying();

      switch (lockAction(time, start, end, nowPlaying)) {
        case "seek-to-start":
          seekTo(start);
          setPosition(start);
          return;
        case "pause-at-end":
          pause();
          seekTo(end);
          setPosition(end);
          setPlaying(false);
          return;
        case "none":
          if (Date.now() >= settleUntil.current) setPosition(time);
          setPlaying(nowPlaying);
      }
    }, POLL_MS);

    return () => window.clearInterval(id);
  }, [ready, start, end, getCurrentTime, isPlaying, seekTo, pause]);

  const toggle = useCallback(() => {
    if (start === null || end === null) return;
    if (isPlaying()) {
      pause();
      setPlaying(false);
      return;
    }
    // С конца фрагмента «играть» значит «сначала».
    if ((getCurrentTime() ?? start) >= end - 0.05) seekTo(start);
    play();
    setPlaying(true);
  }, [start, end, isPlaying, getCurrentTime, seekTo, play, pause]);

  /** Перемотка внутри фрагмента: `offset` — секунды от его начала. */
  const seekWithin = useCallback(
    (offset: number) => {
      if (start === null || end === null) return;
      const target = Math.min(Math.max(start + offset, start), end);
      settleUntil.current = Date.now() + SEEK_SETTLE_MS;
      setPosition(target);
      seekTo(target);
    },
    [start, end, seekTo],
  );

  return { position, playing, toggle, seekWithin };
}
