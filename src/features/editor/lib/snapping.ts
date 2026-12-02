import { clipEnd } from "@/shared/editor/layout";
import type { Project } from "@/shared/editor/project";

/** Порог прилипания в пикселях экрана. */
export const SNAP_PX = 8;

/** Точки прилипания: ноль, курсор, края всех клипов, кроме исключённого. */
export function snapPoints(
  project: Project,
  excludeClipId: string | null,
  playhead: number,
): number[] {
  const points = [0, playhead];
  for (const clip of project.clips) {
    if (clip.id === excludeClipId) continue;
    points.push(clip.start, clipEnd(clip));
  }
  return points;
}

/** Ближайшая точка в пределах порога или null. */
export function nearestPoint(
  value: number,
  points: number[],
  threshold: number,
): number | null {
  let best: number | null = null;
  let bestDistance = threshold;
  for (const point of points) {
    const distance = Math.abs(point - value);
    if (distance <= bestDistance) {
      best = point;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Прилипание отрезка [start, start+duration]: к точке тянется тот край,
 * что ближе. Возвращает новое начало и линию прилипания для подсветки.
 */
export function snapSpan(
  start: number,
  duration: number,
  points: number[],
  threshold: number,
): { start: number; line: number | null } {
  const byStart = nearestPoint(start, points, threshold);
  const byEnd = nearestPoint(start + duration, points, threshold);
  const startDistance = byStart === null ? Infinity : Math.abs(byStart - start);
  const endDistance =
    byEnd === null ? Infinity : Math.abs(byEnd - (start + duration));
  if (byStart !== null && startDistance <= endDistance) {
    return { start: Math.max(0, byStart), line: byStart };
  }
  if (byEnd !== null)
    return { start: Math.max(0, byEnd - duration), line: byEnd };
  return { start: Math.max(0, start), line: null };
}
