import type { Media } from "@/shared/api";
import { visualAlpha } from "@/shared/editor/envelope";
import { placeRect } from "@/shared/editor/geometry";
import {
  isActiveAt,
  mainClipsAt,
  mainTrack,
  trackClips,
} from "@/shared/editor/layout";
import type {
  MediaClip,
  Project,
  TransitionType,
} from "@/shared/editor/project";
import { drawText } from "./text-render";

/*
 * Сборка кадра превью — то же, что делает экспорт (server/render/build-graph.ts):
 * чёрный фон → основная дорожка (с переходом на стыке) → наложения снизу вверх.
 * Переходы повторяют формулы фильтра ffmpeg xfade: progress P идёт 1 → 0.
 */

export type SourceLookup = (clip: MediaClip) => CanvasImageSource | null;

type Ctx = CanvasRenderingContext2D;

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function sourceSize(
  source: CanvasImageSource,
  media: Media | undefined,
): [number, number] {
  if (media?.width && media.height) return [media.width, media.height];
  if (source instanceof HTMLVideoElement)
    return [source.videoWidth || 16, source.videoHeight || 9];
  if (source instanceof HTMLImageElement)
    return [source.naturalWidth || 16, source.naturalHeight || 9];
  return [16, 9];
}

export class Compositor {
  private layerA: HTMLCanvasElement;
  private layerB: HTMLCanvasElement;
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.layerA = document.createElement("canvas");
    this.layerB = document.createElement("canvas");
    this.resize(width, height);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    for (const layer of [this.layerA, this.layerB]) {
      layer.width = width;
      layer.height = height;
    }
  }

  draw(
    ctx: Ctx,
    project: Project,
    t: number,
    sources: SourceLookup,
    media: Record<string, Media>,
  ) {
    const { width: W, height: H } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const main = mainTrack(project);
    if (!main.hidden) {
      const visible = mainClipsAt(project, t);
      const [first, second] = visible;
      if (first && second?.transition) {
        this.drawTransition(ctx, t, first, second, sources, media);
      } else if (first) {
        this.drawMedia(ctx, first, t, sources, media);
      }
    }

    const overlays = project.tracks
      .filter((tr) => tr.kind === "overlay" && !tr.hidden)
      .reverse();
    for (const track of overlays) {
      for (const clip of trackClips(project, track.id)) {
        if (!isActiveAt(clip, t)) continue;
        if (clip.type === "text")
          drawText(ctx, clip, W, H, visualAlpha(clip, t));
        else if (clip.mediaKind !== "audio")
          this.drawMedia(ctx, clip, t, sources, media);
      }
    }
    ctx.restore();
  }

  private drawMedia(
    ctx: Ctx,
    clip: MediaClip,
    t: number,
    sources: SourceLookup,
    media: Record<string, Media>,
  ) {
    const source = sources(clip);
    const alpha = visualAlpha(clip, t);
    if (!source || alpha <= 0) return;
    const [sw, sh] = sourceSize(source, media[clip.mediaId]);
    const rect = placeRect(sw, sh, this.width, this.height, clip.transform);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
  }

  /** Полный кадр одного клипа на чёрном — вход перехода, как сегмент в ffmpeg. */
  private paintLayer(
    layer: HTMLCanvasElement,
    clip: MediaClip,
    t: number,
    sources: SourceLookup,
    media: Record<string, Media>,
  ) {
    const lctx = layer.getContext("2d");
    if (!lctx) return;
    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = "source-over";
    lctx.fillStyle = "#000";
    lctx.fillRect(0, 0, layer.width, layer.height);
    this.drawMedia(lctx, clip, t, sources, media);
  }

  private drawTransition(
    ctx: Ctx,
    t: number,
    prev: MediaClip,
    next: MediaClip,
    sources: SourceLookup,
    media: Record<string, Media>,
  ) {
    const transition = next.transition;
    if (!transition) return;
    const { width: W, height: H } = this;
    this.paintLayer(this.layerA, prev, t, sources, media);
    this.paintLayer(this.layerB, next, t, sources, media);
    const P =
      1 - Math.min(1, Math.max(0, (t - next.start) / transition.duration));
    drawTransitionLayers(
      ctx,
      transition.type,
      P,
      this.layerA,
      this.layerB,
      W,
      H,
    );
  }
}

/** Смешивание двух полных кадров по формулам xfade (P: 1 — только A, 0 — только B). */
export function drawTransitionLayers(
  ctx: Ctx,
  type: TransitionType,
  P: number,
  a: CanvasImageSource,
  b: CanvasImageSource,
  W: number,
  H: number,
) {
  ctx.save();
  switch (type) {
    case "fade":
    case "fadeblack":
    case "fadewhite": {
      // Аддитивная сумма: результат = A·wa + B·wb + цвет·wc на чёрном фоне.
      let wa = P;
      let wb = 1 - P;
      let wc = 0;
      if (type !== "fade") {
        const s1 = smoothstep(0.8, 1, P);
        const s2 = smoothstep(0.2, 1, P);
        wa = s1 * P;
        wb = (1 - s2) * (1 - P);
        wc = (1 - s1) * P + s2 * (1 - P);
      }
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = wa;
      ctx.drawImage(a, 0, 0, W, H);
      ctx.globalAlpha = wb;
      ctx.drawImage(b, 0, 0, W, H);
      if (type === "fadewhite" && wc > 0) {
        ctx.globalAlpha = wc;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, W, H);
      }
      break;
    }
    case "wipeleft": {
      // xfade: x > P·W — второй клип; граница едет справа налево.
      const edge = P * W;
      ctx.drawImage(a, 0, 0, W, H);
      ctx.beginPath();
      ctx.rect(edge, 0, W - edge, H);
      ctx.clip();
      ctx.drawImage(b, 0, 0, W, H);
      break;
    }
    case "slideleft": {
      // Оба кадра едут влево: A уходит, B въезжает справа.
      const shift = (1 - P) * W;
      ctx.drawImage(a, -shift, 0, W, H);
      ctx.drawImage(b, W - shift, 0, W, H);
      break;
    }
  }
  ctx.restore();
}
