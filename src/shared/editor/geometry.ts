import type { Transform } from "./project";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Прямоугольник источника srcW×srcH в кадре frameW×frameH: «вписать»,
 * затем масштаб и центр из трансформации.
 */
export function placeRect(
  srcW: number,
  srcH: number,
  frameW: number,
  frameH: number,
  transform: Transform,
): Rect {
  const fit = Math.min(frameW / srcW, frameH / srcH);
  const width = srcW * fit * transform.scale;
  const height = srcH * fit * transform.scale;
  return {
    x: transform.x * frameW - width / 2,
    y: transform.y * frameH - height / 2,
    width,
    height,
  };
}

/** Кегль текста в пикселях кадра: size задан для короткой стороны 1080. */
export const textPixelSize = (
  size: number,
  scale: number,
  frameW: number,
  frameH: number,
) => (size * scale * Math.min(frameW, frameH)) / 1080;
