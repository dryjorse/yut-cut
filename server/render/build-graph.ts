import { audioFades } from "../../src/shared/editor/envelope.ts";
import { placeRect } from "../../src/shared/editor/geometry.ts";
import {
  clipEnd,
  getTrack,
  layoutMain,
  mainTrack,
  projectDuration,
  trackClips,
  transitionEdges,
} from "../../src/shared/editor/layout.ts";
import {
  FPS,
  type Clip,
  type MediaClip,
  type Project,
} from "../../src/shared/editor/project.ts";

/*
 * Проект → входы и filter_complex для ffmpeg.
 *
 * Композиция повторяет превью (engine/compositor.ts):
 * чёрный фон → основная дорожка (клипы, вписанные в кадр по трансформации,
 * склеенные concat/xfade) → дорожки наложения снизу вверх → текст (PNG
 * всего кадра, нарисованный превью). Звук: каждый клип со своей громкостью
 * и фейдами (на стыках основной дорожки — не короче перехода), сдвинут
 * adelay на своё место и смешан amix без нормализации.
 */

export interface RenderMedia {
  path: string;
  kind: "video" | "audio" | "image";
  width: number | null;
  height: number | null;
  hasAudio: boolean;
}

export interface RenderInput {
  project: Project;
  media: ReadonlyMap<string, RenderMedia>;
  /** clipId → PNG кадра с текстом. */
  textImages: ReadonlyMap<string, string>;
  width: number;
  height: number;
  fps?: number;
}

export interface RenderPlan {
  /** Аргументы входов (-ss/-t/-loop/-i …). */
  inputArgs: string[];
  filter: string;
  duration: number;
  videoLabel: string;
  audioLabel: string;
}

const t = (seconds: number) => Math.max(0, seconds).toFixed(3);
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

export function buildRenderPlan(input: RenderInput): RenderPlan {
  const project = layoutMain(input.project);
  const { width: W, height: H } = input;
  const fps = input.fps ?? FPS;
  const total = projectDuration(project);
  if (total <= 0) throw new Error("В проекте нет клипов");

  const inputArgs: string[] = [];
  const filters: string[] = [];
  let inputCount = 0;
  const clipInput = new Map<string, number>();

  const mediaOf = (clip: MediaClip) => {
    const m = input.media.get(clip.mediaId);
    if (!m) throw new Error(`Нет файла для клипа ${clip.id}`);
    return m;
  };

  /** Вход клипа: отрезок исходника [in, in+duration] или зацикленная картинка. */
  const inputFor = (clip: Clip): number => {
    const existing = clipInput.get(clip.id);
    if (existing !== undefined) return existing;
    if (clip.type === "text") {
      const png = input.textImages.get(clip.id);
      if (!png) throw new Error(`Нет изображения текста ${clip.id}`);
      inputArgs.push(
        "-loop",
        "1",
        "-framerate",
        String(fps),
        "-t",
        t(clip.duration),
        "-i",
        png,
      );
    } else {
      const m = mediaOf(clip);
      if (m.kind === "image") {
        inputArgs.push(
          "-loop",
          "1",
          "-framerate",
          String(fps),
          "-t",
          t(clip.duration),
          "-i",
          m.path,
        );
      } else {
        inputArgs.push("-ss", t(clip.in), "-t", t(clip.duration), "-i", m.path);
      }
    }
    clipInput.set(clip.id, inputCount);
    return inputCount++;
  };

  /** Картинка клипа: масштаб, прозрачность, фейды альфы. Время — от 0. */
  const visualChain = (clip: Clip, label: string): { x: number; y: number } => {
    const index = inputFor(clip);
    const parts = [`[${index}:v]setpts=PTS-STARTPTS`, `fps=${fps}`];
    let x = 0;
    let y = 0;
    if (clip.type === "media") {
      const m = mediaOf(clip);
      const rect = placeRect(m.width ?? W, m.height ?? H, W, H, clip.transform);
      parts.push(`scale=${even(rect.width)}:${even(rect.height)}`);
      x = Math.round(rect.x);
      y = Math.round(rect.y);
    }
    parts.push("format=rgba");
    if (clip.transform.opacity < 1) {
      parts.push(`colorchannelmixer=aa=${clip.transform.opacity.toFixed(3)}`);
    }
    if (clip.fadeIn > 0)
      parts.push(`fade=t=in:st=0:d=${t(clip.fadeIn)}:alpha=1`);
    if (clip.fadeOut > 0) {
      parts.push(
        `fade=t=out:st=${t(clip.duration - clip.fadeOut)}:d=${t(clip.fadeOut)}:alpha=1`,
      );
    }
    filters.push(`${parts.join(",")}[${label}]`);
    return { x, y };
  };

  filters.push(
    `color=c=black:s=${W}x${H}:r=${fps}:d=${t(total)},format=yuv420p,settb=AVTB[base0]`,
  );
  let base = "base0";
  let baseIndex = 0;
  const nextBase = () => `base${++baseIndex}`;

  // Основная дорожка: каждый клип — полный кадр своей длины, затем склейка.
  const main = mainTrack(project);
  const mainClips = trackClips(project, main.id).filter(
    (c): c is MediaClip => c.type === "media",
  );
  if (!main.hidden && mainClips.length > 0) {
    const segments = mainClips.map((clip, i) => {
      const pos = visualChain(clip, `mc${i}`);
      filters.push(
        `color=c=black:s=${W}x${H}:r=${fps}:d=${t(clip.duration)}[mb${i}]`,
      );
      filters.push(
        `[mb${i}][mc${i}]overlay=x=${pos.x}:y=${pos.y}:eof_action=pass,format=yuv420p,setsar=1,settb=AVTB[m${i}]`,
      );
      return `m${i}`;
    });

    let seq = segments[0] ?? "";
    mainClips.forEach((clip, i) => {
      if (i === 0) return;
      const label = `seq${i}`;
      if (clip.transition) {
        filters.push(
          `[${seq}][m${i}]xfade=transition=${clip.transition.type}:duration=${t(clip.transition.duration)}:offset=${t(clip.start)}[${label}]`,
        );
      } else {
        filters.push(`[${seq}][m${i}]concat=n=2:v=1:a=0[${label}]`);
      }
      seq = label;
    });

    const out = nextBase();
    filters.push(`[${base}][${seq}]overlay=eof_action=pass[${out}]`);
    base = out;
  }

  // Наложения: от ближней к основной дорожке до самой верхней.
  const overlayTracks = project.tracks
    .filter((tr) => tr.kind === "overlay" && !tr.hidden)
    .reverse();
  let overlayIndex = 0;
  for (const track of overlayTracks) {
    for (const clip of trackClips(project, track.id)) {
      if (clip.type === "media" && clip.mediaKind === "audio") continue;
      const label = `ov${overlayIndex}`;
      const shifted = `ovs${overlayIndex}`;
      overlayIndex++;
      const pos = visualChain(clip, label);
      filters.push(`[${label}]setpts=PTS+${t(clip.start)}/TB[${shifted}]`);
      const out = nextBase();
      filters.push(
        `[${base}][${shifted}]overlay=x=${pos.x}:y=${pos.y}:eof_action=pass:enable='between(t,${t(clip.start)},${t(clipEnd(clip))})'[${out}]`,
      );
      base = out;
    }
  }
  filters.push(`[${base}]format=yuv420p[vout]`);

  // Звук.
  const audioLabels: string[] = [];
  for (const clip of project.clips) {
    if (clip.type !== "media") continue;
    const track = getTrack(project, clip.trackId);
    if (!track || track.muted) continue;
    const m = mediaOf(clip);
    if (m.kind === "image" || !m.hasAudio) continue;

    const index = inputFor(clip);
    const fades = audioFades(clip, transitionEdges(project, clip));
    const delay = Math.round(clip.start * 1000);
    const parts = [
      `[${index}:a]asetpts=PTS-STARTPTS`,
      "aresample=48000",
      "aformat=sample_fmts=fltp:channel_layouts=stereo",
      `volume=${clip.volume.toFixed(3)}`,
    ];
    if (fades.in > 0) parts.push(`afade=t=in:st=0:d=${t(fades.in)}`);
    if (fades.out > 0)
      parts.push(
        `afade=t=out:st=${t(clip.duration - fades.out)}:d=${t(fades.out)}`,
      );
    parts.push(`adelay=${delay}:all=1`);
    const label = `a${audioLabels.length}`;
    filters.push(`${parts.join(",")}[${label}]`);
    audioLabels.push(label);
  }

  if (audioLabels.length > 0) {
    filters.push(
      `${audioLabels.map((l) => `[${l}]`).join("")}amix=inputs=${audioLabels.length}:normalize=0:dropout_transition=0,apad,atrim=0:${t(total)}[aout]`,
    );
  } else {
    filters.push(`anullsrc=r=48000:cl=stereo,atrim=0:${t(total)}[aout]`);
  }

  return {
    inputArgs,
    filter: filters.join(";\n"),
    duration: total,
    videoLabel: "[vout]",
    audioLabel: "[aout]",
  };
}
