import type { Media } from "@/shared/api";
import {
  clipEnd,
  getTrack,
  layoutMain,
  mainTrack,
  trackClips,
} from "@/shared/editor/layout";
import {
  DEFAULT_STILL_DURATION,
  DEFAULT_TEXT_STYLE,
  DEFAULT_TRANSFORM,
  MIN_CLIP_DURATION,
  OVERLAY_TRANSFORM,
  TEXT_TRANSFORM,
  type Clip,
  type MediaClip,
  type Project,
  type TextClip,
  type Track,
  type TrackKind,
} from "@/shared/editor/project";
import { newId } from "./ids";

/*
 * Операции над проектом — чистые функции Project → Project. Стор вызывает их
 * внутри commit(), так что каждое действие — одна запись в истории.
 * После каждой операции normalize(): пустые дорожки убираются, порядок
 * дорожек восстанавливается, основная дорожка раскладывается встык.
 */

export type ClipClass = "visual" | "audio" | "text";

export function clipClass(
  clip: Pick<Clip, "type"> & { mediaKind?: string },
): ClipClass {
  if (clip.type === "text") return "text";
  return clip.mediaKind === "audio" ? "audio" : "visual";
}

export const mediaClass = (media: Pick<Media, "kind">): ClipClass =>
  media.kind === "audio" ? "audio" : "visual";

export function trackAccepts(
  track: Pick<Track, "kind">,
  cls: ClipClass,
): boolean {
  switch (track.kind) {
    case "main":
      return cls === "visual";
    case "overlay":
      return cls === "visual" || cls === "text";
    case "audio":
      return cls === "audio";
  }
}

const KIND_ORDER: Record<TrackKind, number> = { overlay: 0, main: 1, audio: 2 };
const EPS = 1e-3;

export function normalize(project: Project): Project {
  const used = new Set(project.clips.map((c) => c.trackId));
  const tracks = project.tracks
    .filter((t) => t.kind === "main" || used.has(t.id))
    .map((t, i) => ({ t, i }))
    .sort((a, b) => KIND_ORDER[a.t.kind] - KIND_ORDER[b.t.kind] || a.i - b.i)
    .map(({ t }) => t);
  return layoutMain({ ...project, tracks });
}

const newTrack = (kind: TrackKind): Track => ({
  id: newId(),
  kind,
  muted: false,
  hidden: false,
});

/** Новая крайняя дорожка: наложение — самое верхнее, звук — самый нижний. */
export function addOuterTrack(
  project: Project,
  kind: "overlay" | "audio",
): { project: Project; trackId: string } {
  const track = newTrack(kind);
  const tracks =
    kind === "overlay"
      ? [track, ...project.tracks]
      : [...project.tracks, track];
  return { project: { ...project, tracks }, trackId: track.id };
}

/** Новая дорожка рядом: наложение — над указанной, звук — под ней. */
export function addTrackNextTo(
  project: Project,
  trackId: string,
  kind: "overlay" | "audio",
): { project: Project; trackId: string } {
  const track = newTrack(kind);
  const index = project.tracks.findIndex((t) => t.id === trackId);
  const at =
    index < 0
      ? kind === "overlay"
        ? 0
        : project.tracks.length
      : kind === "overlay"
        ? index
        : index + 1;
  const tracks = [
    ...project.tracks.slice(0, at),
    track,
    ...project.tracks.slice(at),
  ];
  return { project: { ...project, tracks }, trackId: track.id };
}

export function overlapsOnTrack(
  project: Project,
  trackId: string,
  start: number,
  end: number,
  excludeId: string | null,
): boolean {
  return project.clips.some(
    (c) =>
      c.trackId === trackId &&
      c.id !== excludeId &&
      c.start < end - EPS &&
      clipEnd(c) > start + EPS,
  );
}

/** Индекс вставки в основную дорожку: сколько клипов серединой левее t. */
export function mainInsertIndex(
  project: Project,
  t: number,
  excludeId: string | null,
): number {
  const main = mainTrack(project);
  return trackClips(project, main.id)
    .filter((c) => c.id !== excludeId)
    .filter((c) => c.start + c.duration / 2 < t).length;
}

export type DropTarget =
  | { kind: "main"; index: number }
  | { kind: "track"; trackId: string; start: number }
  | { kind: "new"; edge: "top" | "bottom"; start: number };

const withoutTransition = (clip: Clip): Clip =>
  clip.type === "media" ? { ...clip, transition: null } : clip;

function placeMain(project: Project, clip: Clip, index: number): Project {
  const main = mainTrack(project);
  const others = trackClips(project, main.id).filter((c) => c.id !== clip.id);
  const ordered = [
    ...others.slice(0, index),
    { ...clip, trackId: main.id },
    ...others.slice(index),
  ];
  // Порядок задаём временными началами 0,1,2…; layoutMain поставит встык.
  const reindexed = new Map(ordered.map((c, i) => [c.id, { ...c, start: i }]));
  const rest = project.clips.filter(
    (c) => c.id !== clip.id && !reindexed.has(c.id),
  );
  return layoutMain({ ...project, clips: [...rest, ...reindexed.values()] });
}

/** Свободная дорожка: при наложении на соседей клип уходит на новую дорожку рядом. */
function placeFree(project: Project, clip: Clip, trackId: string): Project {
  const track = getTrack(project, trackId);
  let next = project;
  let target = trackId;
  const placed = withoutTransition({ ...clip, start: Math.max(0, clip.start) });
  if (
    track &&
    track.kind !== "main" &&
    overlapsOnTrack(project, trackId, placed.start, clipEnd(placed), clip.id)
  ) {
    const created = addTrackNextTo(project, trackId, track.kind);
    next = created.project;
    target = created.trackId;
  }
  return {
    ...next,
    clips: [
      ...next.clips.filter((c) => c.id !== clip.id),
      { ...placed, trackId: target },
    ],
  };
}

/** Положить клип (новый или существующий) в цель. */
export function applyDrop(
  project: Project,
  clip: Clip,
  target: DropTarget,
): Project {
  switch (target.kind) {
    case "main":
      return normalize(placeMain(project, clip, target.index));
    case "track":
      return normalize(
        placeFree(project, { ...clip, start: target.start }, target.trackId),
      );
    case "new": {
      const kind = clipClass(clip) === "audio" ? "audio" : "overlay";
      const created = addOuterTrack(project, kind);
      return normalize(
        placeFree(
          created.project,
          { ...clip, start: target.start },
          created.trackId,
        ),
      );
    }
  }
}

export function findClip(project: Project, clipId: string): Clip | undefined {
  return project.clips.find((c) => c.id === clipId);
}

export function mapClip(
  project: Project,
  clipId: string,
  update: (clip: Clip) => Clip,
): Project {
  return normalize({
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? update(c) : c)),
  });
}

export function deleteClip(project: Project, clipId: string): Project {
  return normalize({
    ...project,
    clips: project.clips.filter((c) => c.id !== clipId),
  });
}

/** Сколько секунд исходника доступно клипу (видео/звук), для картинок и текста — без предела. */
export function sourceLimit(
  clip: Clip,
  media: Pick<Media, "duration"> | undefined,
): number {
  if (clip.type !== "media" || clip.mediaKind === "image") return Infinity;
  return media?.duration ?? Infinity;
}

/**
 * Обрезка края. value — желаемое время края на таймлайне.
 * Основная дорожка: начало остаётся на месте, остальные клипы сдвигаются
 * (ripple). Свободные дорожки: край не заходит на соседей.
 */
export function trimClip(
  project: Project,
  clipId: string,
  edge: "start" | "end",
  value: number,
  media: Pick<Media, "duration"> | undefined,
): Project {
  const clip = findClip(project, clipId);
  const track = clip && getTrack(project, clip.trackId);
  if (!clip || !track) return project;
  const isMain = track.kind === "main";
  const limit = sourceLimit(clip, media);
  const inPoint = clip.type === "media" ? clip.in : 0;
  const neighbours = trackClips(project, track.id).filter(
    (c) => c.id !== clip.id,
  );

  if (edge === "end") {
    let max = limit - inPoint;
    if (!isMain) {
      const next = neighbours.find((c) => c.start >= clipEnd(clip) - EPS);
      if (next) max = Math.min(max, next.start - clip.start);
    }
    const duration = clamp(value - clip.start, MIN_CLIP_DURATION, max);
    return mapClip(project, clipId, (c) => ({ ...c, duration }));
  }

  let minShift =
    clip.type === "media" && clip.mediaKind !== "image" ? -inPoint : -Infinity;
  if (!isMain) {
    minShift = Math.max(minShift, -clip.start);
    const prev = [...neighbours]
      .reverse()
      .find((c) => clipEnd(c) <= clip.start + EPS);
    if (prev) minShift = Math.max(minShift, clipEnd(prev) - clip.start);
  } else if (!Number.isFinite(minShift)) {
    minShift = -3600; // картинка в основной дорожке растягивается влево без предела
  }
  const shift = clamp(
    value - clip.start,
    minShift,
    clip.duration - MIN_CLIP_DURATION,
  );
  return mapClip(project, clipId, (c) => {
    const moved = {
      ...c,
      duration: c.duration - shift,
      start: isMain ? c.start : c.start + shift,
    };
    return moved.type === "media" && moved.mediaKind !== "image"
      ? { ...moved, in: moved.in + shift }
      : moved;
  });
}

export function maxClipDuration(
  clip: Clip,
  media: Pick<Media, "duration"> | undefined,
): number {
  const inPoint = clip.type === "media" ? clip.in : 0;
  return sourceLimit(clip, media) - inPoint;
}

export function setClipDuration(
  project: Project,
  clipId: string,
  duration: number,
  media: Pick<Media, "duration"> | undefined,
): Project {
  const clip = findClip(project, clipId);
  if (!clip) return project;
  return trimClip(project, clipId, "end", clip.start + duration, media);
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Разрез в момент t: левая часть сохраняет id, правая — новый клип без входящих фейдов/перехода. */
export function splitClip(
  project: Project,
  clipId: string,
  t: number,
): Project {
  const clip = findClip(project, clipId);
  if (!clip) return project;
  const local = t - clip.start;
  if (local < MIN_CLIP_DURATION || clip.duration - local < MIN_CLIP_DURATION)
    return project;

  const left: Clip =
    clip.type === "media"
      ? { ...clip, duration: local, fadeOut: 0, audioFadeOut: 0 }
      : { ...clip, duration: local, fadeOut: 0 };
  const rightBase = {
    ...clip,
    id: newId(),
    start: t,
    duration: clip.duration - local,
    fadeIn: 0,
  };
  const right: Clip =
    rightBase.type === "media"
      ? {
          ...rightBase,
          in: rightBase.mediaKind === "image" ? 0 : rightBase.in + local,
          audioFadeIn: 0,
          transition: null,
        }
      : rightBase;

  return normalize({
    ...project,
    clips: [...project.clips.filter((c) => c.id !== clipId), left, right],
  });
}

/**
 * «Удалить слева/справа» (как Q/W в CapCut): отрезает часть клипа до или
 * после момента t. Это обрезка края ровно по курсору, поэтому основная
 * дорожка сдвигается (ripple), а фейды и переход остаются как были.
 */
export function deleteSide(
  project: Project,
  clipId: string,
  side: "left" | "right",
  t: number,
  media: Pick<Media, "duration"> | undefined,
): Project {
  const clip = findClip(project, clipId);
  if (!clip) return project;
  const local = t - clip.start;
  if (local < MIN_CLIP_DURATION || clip.duration - local < MIN_CLIP_DURATION)
    return project;
  return normalize(
    trimClip(project, clipId, side === "left" ? "start" : "end", t, media),
  );
}

/** Клип под курсором: выделенный, если он под курсором, иначе — на основной дорожке. */
export function clipToSplit(
  project: Project,
  selectedId: string | null,
  t: number,
): Clip | undefined {
  const inside = (c: Clip) =>
    c.start + MIN_CLIP_DURATION <= t && t <= clipEnd(c) - MIN_CLIP_DURATION;
  const selected = selectedId ? findClip(project, selectedId) : undefined;
  if (selected && inside(selected)) return selected;
  const main = mainTrack(project);
  return trackClips(project, main.id).find(inside);
}

export function setTrackFlags(
  project: Project,
  trackId: string,
  flags: Partial<Pick<Track, "muted" | "hidden">>,
): Project {
  return {
    ...project,
    tracks: project.tracks.map((t) =>
      t.id === trackId ? { ...t, ...flags } : t,
    ),
  };
}

export function createMediaClip(media: Media, trackKind: TrackKind): MediaClip {
  const duration =
    media.kind === "image"
      ? DEFAULT_STILL_DURATION
      : (media.duration ?? DEFAULT_STILL_DURATION);
  return {
    id: newId(),
    type: "media",
    mediaId: media.id,
    mediaKind: media.kind,
    trackId: "",
    start: 0,
    duration,
    in: 0,
    transform:
      trackKind === "overlay"
        ? { ...OVERLAY_TRANSFORM }
        : { ...DEFAULT_TRANSFORM },
    fadeIn: 0,
    fadeOut: 0,
    volume: 1,
    audioFadeIn: 0,
    audioFadeOut: 0,
    transition: null,
  };
}

export function createTextClip(): TextClip {
  return {
    id: newId(),
    type: "text",
    trackId: "",
    start: 0,
    duration: DEFAULT_STILL_DURATION,
    transform: { ...TEXT_TRANSFORM },
    fadeIn: 0.3,
    fadeOut: 0.3,
    text: "Ваш текст",
    style: { ...DEFAULT_TEXT_STYLE },
  };
}

/** Куда класть новый клип кнопкой «+»: видео/картинки — в конец основной, звук — к курсору. */
export function quickAddTarget(
  project: Project,
  cls: ClipClass,
  playhead: number,
  duration: number,
): DropTarget {
  if (cls === "visual") {
    const main = mainTrack(project);
    return { kind: "main", index: trackClips(project, main.id).length };
  }
  const kind: TrackKind = cls === "audio" ? "audio" : "overlay";
  const free = project.tracks.find(
    (t) =>
      t.kind === kind &&
      !overlapsOnTrack(project, t.id, playhead, playhead + duration, null),
  );
  return free
    ? { kind: "track", trackId: free.id, start: playhead }
    : {
        kind: "new",
        edge: kind === "audio" ? "bottom" : "top",
        start: playhead,
      };
}
