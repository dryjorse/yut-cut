import { mediaAssetUrl, type Media } from "@/shared/api";
import { audioGain } from "@/shared/editor/envelope";
import {
  clipEnd,
  getTrack,
  isActiveAt,
  projectDuration,
  transitionEdges,
} from "@/shared/editor/layout";
import type { MediaClip, Project } from "@/shared/editor/project";
import { getEditor, useEditorStore } from "../model/editor-store";
import { Compositor } from "./compositor";
import { ensureFonts } from "./text-render";

/*
 * Движок превью.
 *
 * Часы — performance.now() от момента «играть». Каждому клипу с видео/звуком
 * свой <video>/<audio> (один файл может звучать в двух местах сразу).
 * Элементы догоняют часы: мелкое расхождение — скоростью ±10 %, крупное —
 * перемоткой. Звук идёт через Web Audio: громкость и фейды считаются той же
 * функцией audioGain, что и для экспорта.
 */

interface Entry {
  el: HTMLMediaElement;
  gain: GainNode | null;
  lastUsed: number;
}

/** Заранее готовим клипы, которые начнутся в ближайшие секунды. */
const PRELOAD_AHEAD = 1.5;
/** Неиспользуемые элементы живут столько, потом освобождаются. */
const RELEASE_AFTER_MS = 8000;
const HARD_RESYNC = 0.3;

export class PreviewEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly compositor: Compositor;
  private readonly audio: AudioContext;
  private readonly master: GainNode;
  private readonly entries = new Map<string, Entry>();
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly unsubscribe: () => void;
  private raf = 0;
  private renderQueued = false;
  private anchor = { t: 0, now: 0 };
  private emitted = -1;
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas недоступен");
    this.canvas = canvas;
    this.ctx = ctx;
    canvas.width = width;
    canvas.height = height;
    this.compositor = new Compositor(width, height);
    this.audio = new AudioContext();
    this.master = this.audio.createGain();
    this.master.connect(this.audio.destination);

    this.unsubscribe = useEditorStore.subscribe((state, prev) => {
      if (state.playing !== prev.playing) {
        if (state.playing) this.start();
        else this.stop();
        return;
      }
      if (state.playing) {
        // Курсор переставили во время проигрывания — переякорим часы.
        if (state.playhead !== this.emitted)
          this.anchor = { t: state.playhead, now: performance.now() };
        return;
      }
      if (
        state.project !== prev.project ||
        state.playhead !== prev.playhead ||
        state.media !== prev.media
      ) {
        this.requestRender();
      }
    });

    const project = getEditor().project;
    const texts = project?.clips.filter((c) => c.type === "text") ?? [];
    void ensureFonts(texts).then(() => this.requestRender());
    this.requestRender();
  }

  resize(width: number, height: number) {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.compositor.resize(width, height);
    this.requestRender();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    for (const id of [...this.entries.keys()]) this.release(id);
    void this.audio.close();
  }

  /** Перерисовать кадр на паузе (после правки, перемотки, догрузки кадра). */
  requestRender() {
    if (this.renderQueued || this.destroyed) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      const { playing, playhead } = getEditor();
      if (!playing) this.frame(playhead, false);
    });
  }

  private start() {
    const { project, playhead, setPlayhead } = getEditor();
    if (!project) return;
    void this.audio.resume();
    const duration = projectDuration(project);
    const from = playhead >= duration - 0.05 ? 0 : playhead;
    if (from !== playhead) setPlayhead(from);
    this.anchor = { t: from, now: performance.now() };
    this.emitted = from;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    for (const entry of this.entries.values()) {
      entry.el.pause();
      entry.gain?.gain.setTargetAtTime(0, this.audio.currentTime, 0.01);
    }
    this.requestRender();
  }

  private loop = () => {
    const state = getEditor();
    if (!state.playing || !state.project) return;
    const duration = projectDuration(state.project);
    const t = this.anchor.t + (performance.now() - this.anchor.now) / 1000;
    if (t >= duration) {
      this.emitted = duration;
      state.setPlayhead(duration);
      state.setPlaying(false);
      return;
    }
    this.emitted = t;
    state.setPlayhead(t);
    this.frame(t, true);
    this.raf = requestAnimationFrame(this.loop);
  };

  private frame(t: number, playing: boolean) {
    const { project, media } = getEditor();
    if (!project) return;
    this.syncMedia(project, media, t, playing);
    this.compositor.draw(
      this.ctx,
      project,
      t,
      (clip) => this.source(clip),
      media,
    );
  }

  /** Картинка клипа для отрисовки: готовый кадр видео или загруженное изображение. */
  private source(clip: MediaClip): CanvasImageSource | null {
    if (clip.mediaKind === "image") {
      let img = this.images.get(clip.mediaId);
      if (!img) {
        img = new Image();
        img.onload = () => this.requestRender();
        img.src = mediaAssetUrl(clip.mediaId, "proxy");
        this.images.set(clip.mediaId, img);
      }
      return img.complete && img.naturalWidth > 0 ? img : null;
    }
    const entry = this.entries.get(clip.id);
    if (!(entry?.el instanceof HTMLVideoElement)) return null;
    return entry.el.readyState >= 2 ? entry.el : null;
  }

  private syncMedia(
    project: Project,
    media: Record<string, Media>,
    t: number,
    playing: boolean,
  ) {
    const now = performance.now();
    const relevant = new Set<string>();

    for (const clip of project.clips) {
      if (clip.type !== "media" || clip.mediaKind === "image") continue;
      const m = media[clip.mediaId];
      if (m?.status !== "ready") continue;
      const active = isActiveAt(clip, t);
      const upcoming =
        playing && !active && clip.start > t && clip.start - t < PRELOAD_AHEAD;
      if (!active && !upcoming) continue;

      relevant.add(clip.id);
      const entry = this.ensure(clip, m);
      entry.lastUsed = now;
      const { el } = entry;

      if (!active) {
        // Подготовка: стоим на точке входа.
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - clip.in) > 0.05 && !el.seeking)
          el.currentTime = clip.in;
        this.setGain(entry, 0);
        continue;
      }

      const desired = clip.in + (t - clip.start);
      const diff = el.currentTime - desired;
      if (playing) {
        if (el.paused) {
          if (Math.abs(diff) > 0.05) el.currentTime = desired;
          void el.play().catch(() => {});
        } else if (Math.abs(diff) > HARD_RESYNC) {
          el.currentTime = desired;
        } else {
          el.playbackRate = Math.min(1.1, Math.max(0.9, 1 - diff * 0.8));
        }
        const track = getTrack(project, clip.trackId);
        const gain = track?.muted
          ? 0
          : audioGain(clip, t, transitionEdges(project, clip));
        this.setGain(entry, gain);
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(diff) > 0.02 && !el.seeking) el.currentTime = desired;
        this.setGain(entry, 0);
      }
    }

    for (const [id, entry] of this.entries) {
      if (relevant.has(id)) continue;
      if (!entry.el.paused) entry.el.pause();
      this.setGain(entry, 0);
      const clip = project.clips.find((c) => c.id === id);
      const gone = !clip || clipEnd(clip) < t - 2 || clip.start > t + 10;
      if (gone && now - entry.lastUsed > RELEASE_AFTER_MS) this.release(id);
    }
  }

  private setGain(entry: Entry, value: number) {
    entry.gain?.gain.setTargetAtTime(value, this.audio.currentTime, 0.015);
  }

  private ensure(clip: MediaClip, m: Media): Entry {
    const existing = this.entries.get(clip.id);
    if (existing && existing.el.dataset.mediaId === m.id) return existing;
    if (existing) this.release(clip.id);

    const el =
      m.kind === "video"
        ? document.createElement("video")
        : document.createElement("audio");
    el.preload = "auto";
    el.dataset.mediaId = m.id;
    if (el instanceof HTMLVideoElement) el.playsInline = true;
    el.src = mediaAssetUrl(m.id, "proxy");
    const rerender = () => this.requestRender();
    el.addEventListener("seeked", rerender);
    el.addEventListener("loadeddata", rerender);

    let gain: GainNode | null = null;
    try {
      const node = this.audio.createMediaElementSource(el);
      gain = this.audio.createGain();
      gain.gain.value = 0;
      node.connect(gain).connect(this.master);
    } catch {
      // Без Web Audio звук пойдёт напрямую, без фейдов.
    }
    const entry: Entry = { el, gain, lastUsed: performance.now() };
    this.entries.set(clip.id, entry);
    return entry;
  }

  private release(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.el.pause();
    entry.el.removeAttribute("src");
    entry.el.load();
    entry.gain?.disconnect();
    this.entries.delete(id);
  }
}
