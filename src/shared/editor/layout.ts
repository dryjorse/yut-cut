import type {
  Clip,
  MediaClip,
  Project,
  Track,
  TrackKind,
  Transition,
} from "./project";

export const clipEnd = (clip: Clip) => clip.start + clip.duration;

export const byStart = (a: Clip, b: Clip) => a.start - b.start;

export function getTrack(project: Project, trackId: string): Track | undefined {
  return project.tracks.find((t) => t.id === trackId);
}

export function mainTrack(project: Project): Track {
  const track = project.tracks.find((t) => t.kind === "main");
  if (!track) throw new Error("В проекте нет основной дорожки");
  return track;
}

export function trackClips(project: Project, trackId: string): Clip[] {
  return project.clips.filter((c) => c.trackId === trackId).sort(byStart);
}

export function tracksOfKind(project: Project, kind: TrackKind): Track[] {
  return project.tracks.filter((t) => t.kind === kind);
}

/** Самый длинный допустимый переход между двумя клипами. */
export const maxTransitionDuration = (prev: Clip, next: Clip) =>
  Math.min(prev.duration, next.duration) / 2;

/**
 * Магнитная основная дорожка: клипы встык в порядке их начала, переход
 * наслаивает соседей на свою длительность. У первого клипа перехода нет.
 */
export function layoutMain(project: Project): Project {
  const main = mainTrack(project);
  const ordered = trackClips(project, main.id);
  const placed = new Map<string, Clip>();

  let cursor = 0;
  let prev: Clip | null = null;
  for (const clip of ordered) {
    let next: Clip = clip;
    if (clip.type === "media") {
      let transition: Transition | null = prev ? clip.transition : null;
      if (transition && prev) {
        const max = maxTransitionDuration(prev, clip);
        transition =
          max >= 0.05
            ? { ...transition, duration: Math.min(transition.duration, max) }
            : null;
      }
      next = { ...clip, transition };
    }
    const overlap: number =
      next.type === "media" && next.transition ? next.transition.duration : 0;
    next = { ...next, start: Math.max(0, cursor - overlap) };
    placed.set(next.id, next);
    cursor = clipEnd(next);
    prev = next;
  }

  return {
    ...project,
    clips: project.clips.map((c) => placed.get(c.id) ?? c),
  };
}

export function projectDuration(project: Project): number {
  return project.clips.reduce((max, c) => Math.max(max, clipEnd(c)), 0);
}

/** Длительности переходов на входе и выходе клипа основной дорожки. */
export function transitionEdges(
  project: Project,
  clip: Clip,
): { in: number; out: number } {
  const track = getTrack(project, clip.trackId);
  if (track?.kind !== "main") return { in: 0, out: 0 };
  const ordered = trackClips(project, track.id);
  const index = ordered.findIndex((c) => c.id === clip.id);
  const next = ordered[index + 1];
  return {
    in: clip.type === "media" && clip.transition ? clip.transition.duration : 0,
    out:
      next?.type === "media" && next.transition ? next.transition.duration : 0,
  };
}

/** Клипы основной дорожки, видимые в момент t (два — во время перехода). */
export function mainClipsAt(project: Project, t: number): MediaClip[] {
  const main = mainTrack(project);
  return trackClips(project, main.id).filter(
    (c): c is MediaClip => c.type === "media" && c.start <= t && t < clipEnd(c),
  );
}

export const isActiveAt = (clip: Clip, t: number) =>
  clip.start <= t && t < clipEnd(clip);
