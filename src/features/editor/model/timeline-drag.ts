import type { PointerEvent as ReactPointerEvent } from "react";
import { clipEnd, getTrack, trackClips } from "@/shared/editor/layout";
import {
  DEFAULT_TRANSFORM,
  OVERLAY_TRANSFORM,
  TRACK_KINDS,
  type Clip,
  type Project,
  type TrackKind,
} from "@/shared/editor/project";
import { SNAP_PX, snapPoints, snapSpan } from "../lib/snapping";
import {
  applyDrop,
  clipClass,
  findClip,
  mainInsertIndex,
  trackAccepts,
  type ClipClass,
  type DropTarget,
} from "../lib/timeline-ops";
import { getEditor, type DragState } from "./editor-store";
import { HEADER_WIDTH, startEdgeScroll } from "./timeline-scroll";

export { HEADER_WIDTH };

/** Timeline сообщает, где на экране нулевая секунда. */
let laneOrigin: (() => number) | null = null;
export function registerLaneOrigin(origin: () => number) {
  laneOrigin = origin;
  return () => {
    if (laneOrigin === origin) laneOrigin = null;
  };
}

export function timeAtClientX(clientX: number): number | null {
  if (!laneOrigin) return null;
  return (clientX - laneOrigin()) / getEditor().zoom;
}

type RowHit =
  { type: "track"; trackId: string } | { type: "new"; edge: "top" | "bottom" };

/** Строка таймлайна под курсором (по data-атрибутам строк). */
function rowAt(x: number, y: number): RowHit | null {
  const row = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-drop-row]");
  if (!row) return null;
  const { trackId, newEdge } = row.dataset;
  if (newEdge === "top" || newEdge === "bottom")
    return { type: "new", edge: newEdge };
  return trackId ? { type: "track", trackId } : null;
}

interface Subject {
  clip: Clip;
  cls: ClipClass;
  /** Клип, который тащим (его края не притягивают); null для нового. */
  excludeId: string | null;
  /** Сколько секунд от начала клипа до точки захвата. */
  grabOffset: number;
}

function resolve(
  subject: Subject,
  x: number,
  y: number,
): Pick<DragState, "target" | "snapLine"> {
  const { project, zoom, playhead } = getEditor();
  const hit = rowAt(x, y);
  const time = timeAtClientX(x);
  if (!project || !hit || time === null)
    return { target: null, snapLine: null };

  const points = snapPoints(project, subject.excludeId, playhead);
  const snapped = snapSpan(
    Math.max(0, time - subject.grabOffset),
    subject.clip.duration,
    points,
    SNAP_PX / zoom,
  );

  if (hit.type === "new") {
    const fits =
      hit.edge === "top" ? subject.cls !== "audio" : subject.cls === "audio";
    return fits
      ? {
          target: { kind: "new", edge: hit.edge, start: snapped.start },
          snapLine: snapped.line,
        }
      : { target: null, snapLine: null };
  }

  const track = getTrack(project, hit.trackId);
  if (!track || !trackAccepts(track, subject.cls))
    return { target: null, snapLine: null };

  if (track.kind === "main") {
    const index = mainInsertIndex(project, time, subject.excludeId);
    const others = trackClips(project, track.id).filter(
      (c) => c.id !== subject.excludeId,
    );
    const next = others[index];
    const last = others.at(-1);
    const boundary = next ? next.start : last ? clipEnd(last) : 0;
    return { target: { kind: "main", index }, snapLine: boundary };
  }
  return {
    target: { kind: "track", trackId: track.id, start: snapped.start },
    snapLine: snapped.line,
  };
}

/** Трансформация нового клипа под дорожку: в наложении — «картинка в картинке». */
function fitTransform(clip: Clip, target: DropTarget, project: Project): Clip {
  if (clip.type !== "media" || clip.mediaKind === "audio") return clip;
  const kind: TrackKind =
    target.kind === "main"
      ? "main"
      : target.kind === "new"
        ? "overlay"
        : (getTrack(project, target.trackId)?.kind ?? "overlay");
  return {
    ...clip,
    transform: {
      ...(kind === "overlay" ? OVERLAY_TRANSFORM : DEFAULT_TRANSFORM),
    },
  };
}

/**
 * Начать перетаскивание по нажатию. Если курсор почти не сдвинулся — это клик
 * (onClick). Иначе на отпускании клип кладётся в найденную цель одной записью
 * истории.
 */
export function beginDrag(
  event: ReactPointerEvent,
  options: {
    clip: Clip;
    source: DragState["source"];
    label: string;
    grabOffset: number;
    onClick?: () => void;
  },
) {
  if (event.button !== 0) return;
  event.preventDefault();
  const { clip, source, label, grabOffset, onClick } = options;
  const subject: Subject = {
    clip,
    cls: clipClass(clip),
    excludeId: source.type === "clip" ? source.clipId : null,
    grabOffset,
  };
  const startX = event.clientX;
  const startY = event.clientY;
  let moved = false;

  const update = (x: number, y: number) => {
    getEditor().setDrag({
      source,
      clientX: x,
      clientY: y,
      duration: clip.duration,
      label,
      ...resolve(subject, x, y),
    });
  };

  // У края таймлайна он едет сам, а цель пересчитывается под курсором.
  const edge = startEdgeScroll((x, y) => {
    if (moved) update(x, y);
  });

  const onMove = (e: PointerEvent) => {
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 4)
      return;
    moved = true;
    edge.move(e.clientX, e.clientY);
    update(e.clientX, e.clientY);
  };

  const finish = (apply: boolean) => {
    edge.stop();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("keydown", onKey);
    const state = getEditor();
    const drag = state.drag;
    state.setDrag(null);
    if (!moved) {
      if (apply) onClick?.();
      return;
    }
    const target = drag?.target;
    if (!apply || !target || !state.project) return;
    const current =
      source.type === "clip"
        ? (findClip(state.project, source.clipId) ?? clip)
        : clip;
    const prepared =
      source.type === "media"
        ? fitTransform(current, target, state.project)
        : current;
    state.commit((p) => applyDrop(p, prepared, target));
    state.select(prepared.id);
  };

  const onUp = () => finish(true);
  const onCancel = () => finish(false);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "Escape") finish(false);
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("keydown", onKey);
}

export const isTrackKind = (value: string | undefined): value is TrackKind =>
  TRACK_KINDS.some((k) => k === value);
