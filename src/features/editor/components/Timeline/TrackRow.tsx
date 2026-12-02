import {
  Eye,
  EyeOff,
  Film,
  Layers,
  Music,
  Volume2,
  VolumeX,
} from "lucide-react";
import { clipEnd, trackClips } from "@/shared/editor/layout";
import {
  DEFAULT_TRANSITION_DURATION,
  type Project,
  type Track,
} from "@/shared/editor/project";
import { cn } from "@/shared/lib/cn";
import { mapClip, setTrackFlags } from "../../lib/timeline-ops";
import { getEditor, useEditorStore } from "../../model/editor-store";
import { beginPan } from "../../model/timeline-scroll";
import { TimelineClip } from "./TimelineClip";

export interface TrackRowProps {
  track: Track;
  label: string;
  project: Project;
  zoom: number;
}

/** Высота полосы: основная выше (на ней раскадровка крупнее). */
const rowHeight = (track: Pick<Track, "kind">) =>
  track.kind === "main" ? 64 : 48;

export function TrackRow({ track, label, project, zoom }: TrackRowProps) {
  const drag = useEditorStore((s) => s.drag);
  const clips = trackClips(project, track.id);
  const height = rowHeight(track);
  const Icon =
    track.kind === "main" ? Film : track.kind === "audio" ? Music : Layers;
  const canHide = track.kind !== "audio";
  const target = drag?.target;
  const ghost =
    target?.kind === "track" && target.trackId === track.id ? target : null;
  const insertAt =
    target?.kind === "main" && track.kind === "main" ? drag?.snapLine : null;

  const toggle = (flags: Partial<Pick<Track, "muted" | "hidden">>) =>
    getEditor().commit((p) => setTrackFlags(p, track.id, flags));

  return (
    <div
      data-drop-row
      data-track-id={track.id}
      className={cn(
        "group/row flex border-b border-line/70",
        track.kind === "main" && "bg-surface-raised/40",
        (ghost !== null || insertAt != null) && "bg-brand-soft",
      )}
      style={{ height }}
    >
      <div className="sticky start-0 z-20 flex w-36 shrink-0 items-center gap-1 border-e border-line bg-surface px-2">
        <Icon className="size-3.5 shrink-0 text-fg-muted" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-2xs text-fg-muted">
          {label}
        </span>
        {canHide && (
          <button
            type="button"
            className="grid size-6 cursor-pointer place-items-center rounded text-fg-muted hover:bg-surface-raised hover:text-fg"
            aria-label={
              track.hidden ? `Показать «${label}»` : `Скрыть «${label}»`
            }
            aria-pressed={track.hidden}
            onClick={() => toggle({ hidden: !track.hidden })}
          >
            {track.hidden ? (
              <EyeOff className="size-3.5" />
            ) : (
              <Eye className="size-3.5" />
            )}
          </button>
        )}
        <button
          type="button"
          className="grid size-6 cursor-pointer place-items-center rounded text-fg-muted hover:bg-surface-raised hover:text-fg"
          aria-label={
            track.muted
              ? `Включить звук «${label}»`
              : `Выключить звук «${label}»`
          }
          aria-pressed={track.muted}
          onClick={() => toggle({ muted: !track.muted })}
        >
          {track.muted ? (
            <VolumeX className="size-3.5 text-brand" />
          ) : (
            <Volume2 className="size-3.5" />
          )}
        </button>
      </div>

      <div
        className={cn(
          "relative flex-1 cursor-grab touch-none",
          track.hidden && "opacity-40",
        )}
        onPointerDown={(e) => {
          // Пустое место: тянем — «рука», щелчок — снять выделение.
          if (e.target !== e.currentTarget || e.button !== 0) return;
          beginPan(e, () => getEditor().select(null));
        }}
      >
        {clips.map((clip) => (
          <TimelineClip
            key={clip.id}
            clip={clip}
            project={project}
            zoom={zoom}
            height={height - 8}
          />
        ))}

        {track.kind === "main" &&
          clips
            .slice(1)
            .map((clip, i) => (
              <TransitionMarker
                key={clip.id}
                project={project}
                clipId={clip.id}
                prevEnd={clipEnd(clips[i] ?? clip)}
                zoom={zoom}
              />
            ))}

        {ghost && drag && (
          <div
            className="pointer-events-none absolute inset-y-1 z-30 rounded-md border-2 border-dashed border-brand bg-brand-soft"
            style={{ left: ghost.start * zoom, width: drag.duration * zoom }}
          />
        )}
        {insertAt !== null && insertAt !== undefined && (
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-1 -translate-x-1/2 rounded-full bg-brand"
            style={{ left: insertAt * zoom }}
          />
        )}
      </div>
    </div>
  );
}

/** Стык клипов основной дорожки: переход (жёлтая зона) или «+» для добавления. */
function TransitionMarker({
  project,
  clipId,
  prevEnd,
  zoom,
}: {
  project: Project;
  clipId: string;
  prevEnd: number;
  zoom: number;
}) {
  const clip = project.clips.find((c) => c.id === clipId);
  if (clip?.type !== "media") return null;
  const transition = clip.transition;

  const add = () => {
    const s = getEditor();
    s.select(clip.id);
    if (!transition) {
      s.commit((p) =>
        mapClip(p, clip.id, (c) =>
          c.type === "media"
            ? {
                ...c,
                transition: {
                  type: "fade",
                  duration: DEFAULT_TRANSITION_DURATION,
                },
              }
            : c,
        ),
      );
    }
  };

  return (
    <>
      {transition && (
        <div
          className="pointer-events-none absolute inset-y-1 z-10 rounded-sm border-x-2 border-transition bg-transition/25"
          style={{
            left: clip.start * zoom,
            width: (prevEnd - clip.start) * zoom,
          }}
        />
      )}
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={add}
        title={transition ? "Переход — настроить" : "Добавить переход"}
        aria-label={transition ? "Настроить переход" : "Добавить переход"}
        className={cn(
          "absolute top-1/2 z-20 grid size-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border text-2xs leading-none font-bold transition-opacity",
          transition
            ? "border-transition bg-transition text-canvas"
            : "border-line-strong bg-surface text-fg-muted opacity-0 group-hover/row:opacity-100 hover:text-fg",
        )}
        style={{ left: ((clip.start + prevEnd) / 2) * zoom }}
      >
        {transition ? "⧓" : "+"}
      </button>
    </>
  );
}
