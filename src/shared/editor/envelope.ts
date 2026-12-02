import type { Clip, MediaClip } from "./project";

/**
 * Линейное нарастание/спад на краях клипа. Произведение двух рамп — так же
 * ведут себя последовательные фильтры fade/afade в ffmpeg.
 */
export function fadeFactor(
  local: number,
  duration: number,
  fadeIn: number,
  fadeOut: number,
): number {
  let factor = 1;
  if (fadeIn > 0) factor *= clamp01(local / fadeIn);
  if (fadeOut > 0) factor *= clamp01((duration - local) / fadeOut);
  return factor;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Непрозрачность картинки клипа в момент t (таймлайн). */
export function visualAlpha(clip: Clip, t: number): number {
  return (
    clip.transform.opacity *
    fadeFactor(t - clip.start, clip.duration, clip.fadeIn, clip.fadeOut)
  );
}

export interface AutoFades {
  in: number;
  out: number;
}

/** Фейды звука: пользовательские, но не короче перехода на стыке. */
export function audioFades(clip: MediaClip, auto: AutoFades) {
  return {
    in: Math.max(clip.audioFadeIn, auto.in),
    out: Math.max(clip.audioFadeOut, auto.out),
  };
}

/** Громкость клипа в момент t (таймлайн). */
export function audioGain(clip: MediaClip, t: number, auto: AutoFades): number {
  const fades = audioFades(clip, auto);
  return (
    clip.volume * fadeFactor(t - clip.start, clip.duration, fades.in, fades.out)
  );
}
