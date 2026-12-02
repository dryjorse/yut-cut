import { Image as ImageIcon, Music, Type, Video } from "lucide-react";
import type { PointerEvent } from "react";
import { mediaAssetUrl } from "@/shared/api";
import { audioFades } from "@/shared/editor/envelope";
import { transitionEdges } from "@/shared/editor/layout";
import type { Clip, Project } from "@/shared/editor/project";
import { cn } from "@/shared/lib/cn";
import { formatTime } from "@/shared/lib/time";
import { gestureKey } from "../../lib/gesture-key";
import { nearestPoint, SNAP_PX, snapPoints } from "../../lib/snapping";
import { trimClip } from "../../lib/timeline-ops";
import { getEditor, useEditorStore } from "../../model/editor-store";
import { beginDrag, timeAtClientX } from "../../model/timeline-drag";
import { startEdgeScroll } from "../../model/timeline-scroll";
import { ClipThumbs } from "./ClipThumbs";
import { ClipWaveform } from "./ClipWaveform";

export interface TimelineClipProps {
  clip: Clip;
  project: Project;
  zoom: number;
  height: number;
}

const DURATION_BADGE_MIN_WIDTH = 96;

const formatDuration = (seconds: number) =>
  `${(Math.round(seconds * 10) / 10).toFixed(1).replace(".", ",")} с`;

const ICONS = { video: Video, image: ImageIcon, audio: Music, text: Type };

/** Перетаскивание края: обрезка с прилипанием, одной записью в истории. */
function startTrim(event: PointerEvent, clip: Clip, edge: "start" | "end") {
  if (event.button !== 0) return;
  event.stopPropagation();
  event.preventDefault();
  const state = getEditor();
  state.select(clip.id);
  const key = gestureKey(`trim:${clip.id}:${edge}`);

  const trimTo = (clientX: number) => {
    const s = getEditor();
    const time = timeAtClientX(clientX);
    if (time === null || !s.project) return;
    const snapped = nearestPoint(
      time,
      snapPoints(s.project, clip.id, s.playhead),
      SNAP_PX / s.zoom,
    );
    const media = clip.type === "media" ? s.media[clip.mediaId] : undefined;
    s.commit((p) => trimClip(p, clip.id, edge, snapped ?? time, media), key);
  };
  // Тянем край к краю таймлайна — он прокручивается, обрезка продолжается.
  const scroll = startEdgeScroll((x) => trimTo(x));
  const onMove = (e: globalThis.PointerEvent) => {
    scroll.move(e.clientX, e.clientY);
    trimTo(e.clientX);
  };
  const onUp = () => {
    scroll.stop();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

export function TimelineClip({
  clip,
  project,
  zoom,
  height,
}: TimelineClipProps) {
  const selected = useEditorStore((s) => s.selectedClipId === clip.id);
  const dragging = useEditorStore(
    (s) => s.drag?.source.type === "clip" && s.drag.source.clipId === clip.id,
  );
  const media = useEditorStore((s) =>
    clip.type === "media" ? s.media[clip.mediaId] : undefined,
  );

  const kind = clip.type === "text" ? "text" : clip.mediaKind;
  const Icon = ICONS[kind];
  const label =
    clip.type === "text"
      ? clip.text.split("\n")[0] || "Текст"
      : (media?.name ?? "Файл");
  const width = clip.duration * zoom;
  const inPoint = clip.type === "media" ? clip.in : 0;
  const hasAudio =
    clip.type === "media" && kind !== "image" && media?.waveformRate != null;

  const onPointerDown = (event: PointerEvent) => {
    getEditor().select(clip.id);
    const time = timeAtClientX(event.clientX) ?? clip.start;
    beginDrag(event, {
      clip,
      source: { type: "clip", clipId: clip.id },
      label,
      grabOffset: time - clip.start,
    });
  };

  return (
    <div
      className={cn(
        "group/clip absolute inset-y-1 cursor-grab touch-none overflow-hidden rounded-md border select-none active:cursor-grabbing",
        kind === "video" && "border-line-strong bg-clip-video",
        kind === "image" && "border-line-strong bg-clip-image",
        kind === "audio" && "border-clip-wave/30 bg-clip-audio",
        kind === "text" && "border-clip-text-fg/30 bg-clip-text",
        selected && "z-10 border-brand ring-2 ring-brand",
        dragging && "opacity-40",
      )}
      style={{ left: clip.start * zoom, width: Math.max(2, width) }}
      onPointerDown={onPointerDown}
      title={`${label} · ${formatTime(clip.duration)}`}
    >
      {kind === "video" && media && (
        <ClipThumbs
          media={media}
          from={inPoint}
          duration={clip.duration}
          zoom={zoom}
          height={height}
        />
      )}
      {kind === "image" && clip.type === "media" && (
        <div
          className="absolute inset-0 bg-contain bg-repeat-x opacity-70"
          style={{
            backgroundImage: `url(${mediaAssetUrl(clip.mediaId, "proxy")})`,
          }}
          aria-hidden
        />
      )}
      {hasAudio && clip.type === "media" && media?.waveformRate && (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0",
            kind === "audio" ? "top-4" : "h-4 bg-black/40",
          )}
        >
          <ClipWaveform
            mediaId={clip.mediaId}
            rate={media.waveformRate}
            from={inPoint}
            duration={clip.duration}
            zoom={zoom}
          />
        </div>
      )}
      {clip.type === "media" && hasAudio && (
        <VolumeEnvelope clip={clip} project={project} />
      )}

      <div className="relative flex items-center gap-1 truncate px-1.5 pt-0.5 text-2xs font-medium text-fg drop-shadow">
        <Icon
          className={cn(
            "size-3 shrink-0",
            kind === "text" && "text-clip-text-fg",
          )}
          aria-hidden
        />
        <span className="truncate">{label}</span>
      </div>

      {selected && width >= DURATION_BADGE_MIN_WIDTH && (
        <span className="pointer-events-none absolute end-2.5 bottom-1 rounded-sm bg-black/70 px-1 font-mono text-2xs text-fg">
          {formatDuration(clip.duration)}
        </span>
      )}

      <div
        className="absolute inset-y-0 start-0 w-2 cursor-ew-resize bg-white/0 transition-colors group-hover/clip:bg-white/25"
        onPointerDown={(e) => startTrim(e, clip, "start")}
        aria-hidden
      />
      <div
        className="absolute inset-y-0 end-0 w-2 cursor-ew-resize bg-white/0 transition-colors group-hover/clip:bg-white/25"
        onPointerDown={(e) => startTrim(e, clip, "end")}
        aria-hidden
      />
    </div>
  );
}

/** Линия громкости с фейдами — как будет звучать клип. */
function VolumeEnvelope({
  clip,
  project,
}: {
  clip: Extract<Clip, { type: "media" }>;
  project: Project;
}) {
  const fades = audioFades(clip, transitionEdges(project, clip));
  const d = clip.duration;
  const y = 100 - Math.min(2, clip.volume) * 45;
  const fi = (Math.min(fades.in, d) / d) * 100;
  const fo = 100 - (Math.min(fades.out, d) / d) * 100;
  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full text-fg/70"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      <polyline
        points={`0,100 ${fi},${y} ${fo},${y} 100,100`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
