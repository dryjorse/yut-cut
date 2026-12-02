import type { PointerEvent } from "react";
import type { Media } from "@/shared/api";
import { placeRect, type Rect } from "@/shared/editor/geometry";
import { getTrack, isActiveAt, trackClips } from "@/shared/editor/layout";
import type { Clip, Project, Transform } from "@/shared/editor/project";
import { textRect } from "../../engine/text-render";
import { gestureKey } from "../../lib/gesture-key";
import { mapClip } from "../../lib/timeline-ops";
import { getEditor, useEditorStore } from "../../model/editor-store";

export interface TransformOverlayProps {
  width: number;
  height: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;
const measure = () =>
  (measureCtx ??= document.createElement("canvas").getContext("2d"));

/** Прямоугольник видимого клипа в координатах кадра. */
function clipRect(
  clip: Clip,
  media: Record<string, Media>,
  W: number,
  H: number,
): Rect | null {
  if (clip.type === "text") {
    const ctx = measure();
    return ctx ? textRect(ctx, clip, W, H) : null;
  }
  if (clip.mediaKind === "audio") return null;
  const m = media[clip.mediaId];
  return placeRect(m?.width ?? W, m?.height ?? H, W, H, clip.transform);
}

/** Верхний видимый клип в точке кадра — для выбора кликом по превью. */
function hitTest(
  project: Project,
  media: Record<string, Media>,
  t: number,
  x: number,
  y: number,
  W: number,
  H: number,
) {
  const visualTracks = project.tracks.filter(
    (tr) => tr.kind !== "audio" && !tr.hidden,
  );
  for (const track of visualTracks) {
    const clips = trackClips(project, track.id)
      .filter((c) => isActiveAt(c, t))
      .reverse();
    for (const clip of clips) {
      const r = clipRect(clip, media, W, H);
      if (
        r &&
        x >= r.x &&
        x <= r.x + r.width &&
        y >= r.y &&
        y <= r.y + r.height
      )
        return clip;
    }
  }
  return null;
}

const CORNERS = [
  { key: "nw", className: "-start-1.5 -top-1.5 cursor-nwse-resize" },
  { key: "ne", className: "-end-1.5 -top-1.5 cursor-nesw-resize" },
  { key: "sw", className: "-start-1.5 -bottom-1.5 cursor-nesw-resize" },
  { key: "se", className: "-end-1.5 -bottom-1.5 cursor-nwse-resize" },
] as const;

/**
 * Рамка выделенного клипа поверх превью: тянуть — двигать, углы — масштаб.
 * Клик по кадру выбирает верхний клип под курсором.
 */
export function TransformOverlay({
  width: W,
  height: H,
}: TransformOverlayProps) {
  const project = useEditorStore((s) => s.project);
  const media = useEditorStore((s) => s.media);
  const playing = useEditorStore((s) => s.playing);
  const playhead = useEditorStore((s) => s.playhead);
  const selectedId = useEditorStore((s) => s.selectedClipId);
  if (!project) return null;

  const selected = project.clips.find((c) => c.id === selectedId);
  const track = selected && getTrack(project, selected.trackId);
  const rect =
    !playing &&
    selected &&
    track?.kind !== "audio" &&
    !track?.hidden &&
    isActiveAt(selected, playhead)
      ? clipRect(selected, media, W, H)
      : null;

  const frameBox = (el: Element) =>
    el.closest("[data-frame]")?.getBoundingClientRect() ?? null;

  const onFramePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const y = ((event.clientY - box.top) / box.height) * H;
    const hit = hitTest(project, media, playhead, x, y, W, H);
    getEditor().select(hit?.id ?? null);
    if (hit) startMove(event, hit.id, hit.transform);
  };

  const startMove = (event: PointerEvent, clipId: string, start: Transform) => {
    event.stopPropagation();
    event.preventDefault();
    const box = frameBox(event.currentTarget);
    if (!box) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const key = gestureKey(`move:${clipId}`);
    const onMove = (e: globalThis.PointerEvent) => {
      let x = start.x + (e.clientX - x0) / box.width;
      let y = start.y + (e.clientY - y0) / box.height;
      // Прилипание к центру кадра.
      if (Math.abs(x - 0.5) < 0.012) x = 0.5;
      if (Math.abs(y - 0.5) < 0.012) y = 0.5;
      getEditor().commit(
        (p) =>
          mapClip(p, clipId, (c) => ({
            ...c,
            transform: { ...c.transform, x, y },
          })),
        key,
      );
    };
    listen(onMove);
  };

  const startScale = (
    event: PointerEvent,
    clipId: string,
    start: Transform,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    const box = frameBox(event.currentTarget);
    if (!box) return;
    const cx = box.left + start.x * box.width;
    const cy = box.top + start.y * box.height;
    const d0 = Math.max(4, Math.hypot(event.clientX - cx, event.clientY - cy));
    const key = gestureKey(`scale:${clipId}`);
    const onMove = (e: globalThis.PointerEvent) => {
      const scale = Math.min(
        10,
        Math.max(
          0.05,
          (start.scale * Math.hypot(e.clientX - cx, e.clientY - cy)) / d0,
        ),
      );
      getEditor().commit(
        (p) =>
          mapClip(p, clipId, (c) => ({
            ...c,
            transform: { ...c.transform, scale },
          })),
        key,
      );
    };
    listen(onMove);
  };

  return (
    <div
      data-frame
      className="absolute inset-0 overflow-hidden"
      onPointerDown={onFramePointerDown}
    >
      {rect && selected && (
        <div
          className="absolute cursor-move border-2 border-brand"
          style={{
            left: `${(rect.x / W) * 100}%`,
            top: `${(rect.y / H) * 100}%`,
            width: `${(rect.width / W) * 100}%`,
            height: `${(rect.height / H) * 100}%`,
          }}
          onPointerDown={(e) => startMove(e, selected.id, selected.transform)}
        >
          {CORNERS.map((corner) => (
            <span
              key={corner.key}
              className={`absolute size-3 rounded-sm border-2 border-brand bg-white ${corner.className}`}
              onPointerDown={(e) =>
                startScale(e, selected.id, selected.transform)
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function listen(onMove: (e: globalThis.PointerEvent) => void) {
  const move = (e: globalThis.PointerEvent) => onMove(e);
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}
