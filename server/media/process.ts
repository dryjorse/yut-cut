import { stat, writeFile } from "node:fs/promises";
import { z } from "zod";
import type { MediaKind } from "../../src/shared/editor/project.ts";
import { FfmpegError, runFfmpeg, runFfprobe } from "../ffmpeg.ts";
import {
  findMedia,
  mediaPath,
  updateMedia,
  type StoredMedia,
} from "./store.ts";

/*
 * Подготовка импортированного файла:
 * 1. ffprobe — тип, длительность, размер кадра (с учётом поворота), есть ли звук;
 * 2. превью-копия: видео 720p H.264 с ключевым кадром каждые 0,5 с (быстрая
 *    перемотка в браузере, HEVC/ProRes тоже играют), звук — AAC;
 * 3. раскадровка для таймлайна (одна JPEG-полоса) и волна (байт на пик).
 * Экспорт берёт оригинал, превью-копия нужна только редактору.
 */

const streamSchema = z.object({
  codec_type: z.string().optional(),
  codec_name: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  disposition: z
    .object({ attached_pic: z.number().optional() })
    .partial()
    .optional(),
  tags: z.record(z.string(), z.string()).optional(),
  side_data_list: z
    .array(z.object({ rotation: z.number().optional() }).partial())
    .optional(),
});
const probeSchema = z.object({
  format: z
    .object({
      duration: z.string().optional(),
      format_name: z.string().optional(),
    })
    .partial()
    .optional(),
  streams: z.array(streamSchema).default([]),
});

export interface ProbeResult {
  kind: MediaKind;
  duration: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
}

export async function probe(file: string): Promise<ProbeResult> {
  const parsed = probeSchema.safeParse(await runFfprobe(file));
  if (!parsed.success) throw new Error("Не удалось прочитать файл");
  const { format, streams } = parsed.data;

  const video = streams.find(
    (s) => s.codec_type === "video" && !s.disposition?.attached_pic,
  );
  const hasAudio = streams.some((s) => s.codec_type === "audio");
  const formatName = format?.format_name ?? "";
  const isImage = /image2|_pipe$|^png|^webp/.test(formatName) && !!video;
  const rawDuration = Number(format?.duration);
  const duration =
    Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : null;

  if (!video && !hasAudio) throw new Error("В файле нет ни видео, ни звука");

  let width = video?.width ?? null;
  let height = video?.height ?? null;
  const rotation =
    video?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ??
    Number(video?.tags?.rotate ?? 0);
  if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];

  if (isImage)
    return { kind: "image", duration: null, width, height, hasAudio: false };
  if (video) {
    if (!duration) throw new Error("Не удалось определить длительность видео");
    return { kind: "video", duration, width, height, hasAudio };
  }
  if (!duration) throw new Error("Не удалось определить длительность звука");
  return { kind: "audio", duration, width: null, height: null, hasAudio: true };
}

const PROXY_BOX = 1280;
const THUMB_HEIGHT = 72;
const MAX_THUMBS = 120;
export const WAVEFORM_RATE = 50;
const WAVEFORM_SAMPLE_RATE = 4000;

async function makeVideoProxy(
  m: StoredMedia,
  src: string,
  dst: string,
  onProgress: (p: number) => void,
) {
  await runFfmpeg(
    [
      "-i",
      src,
      "-map",
      "0:v:0",
      "-map",
      "0:a:0?",
      "-vf",
      `scale=w='min(${PROXY_BOX},iw)':h='min(${PROXY_BOX},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "26",
      "-g",
      "15",
      "-keyint_min",
      "15",
      "-sc_threshold",
      "0",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      dst,
    ],
    { onProgress: (s) => onProgress(m.duration ? s / m.duration : 0) },
  );
}

async function makeAudioProxy(
  m: StoredMedia,
  src: string,
  dst: string,
  onProgress: (p: number) => void,
) {
  await runFfmpeg(
    [
      "-i",
      src,
      "-map",
      "0:a:0",
      "-vn",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      dst,
    ],
    { onProgress: (s) => onProgress(m.duration ? s / m.duration : 0) },
  );
}

async function makeThumbs(m: StoredMedia, src: string, dst: string) {
  const duration = m.duration ?? 1;
  const count = Math.min(MAX_THUMBS, Math.max(1, Math.ceil(duration / 2)));
  const interval = duration / count;
  await runFfmpeg([
    "-skip_frame",
    "nokey",
    "-i",
    src,
    "-an",
    "-vf",
    `fps=${(1 / interval).toFixed(6)},scale=-2:${THUMB_HEIGHT},tile=${count}x1`,
    "-frames:v",
    "1",
    "-q:v",
    "6",
    dst,
  ]);
  const info = await probe(dst).catch(() => null);
  const width = info?.width
    ? info.width / count
    : Math.round((THUMB_HEIGHT * (m.width ?? 16)) / (m.height ?? 9));
  return { count, interval, width, height: THUMB_HEIGHT };
}

async function makeWaveform(src: string, dst: string) {
  const pcm = await runFfmpeg(
    [
      "-i",
      src,
      "-vn",
      "-ac",
      "1",
      "-ar",
      String(WAVEFORM_SAMPLE_RATE),
      "-f",
      "s16le",
      "-",
    ],
    { captureStdout: true },
  );
  const samples = new Int16Array(
    pcm.buffer,
    pcm.byteOffset,
    Math.floor(pcm.byteLength / 2),
  );
  const perPeak = WAVEFORM_SAMPLE_RATE / WAVEFORM_RATE;
  const peaks = new Uint8Array(Math.ceil(samples.length / perPeak));
  for (let i = 0; i < peaks.length; i++) {
    let max = 0;
    const end = Math.min(samples.length, (i + 1) * perPeak);
    for (let j = i * perPeak; j < end; j++) {
      const v = Math.abs(samples[j] ?? 0);
      if (v > max) max = v;
    }
    peaks[i] = Math.min(255, Math.round((max / 32768) * 255));
  }
  await writeFile(dst, peaks);
}

async function processOne(id: string) {
  let m = findMedia(id);
  if (!m) return;
  const src = mediaPath(m, m.originalFile);

  try {
    const info = await probe(src);
    m = await updateMedia(id, { ...info, progress: 0.02 });

    if (info.kind === "image") {
      await updateMedia(id, {
        status: "ready",
        progress: 1,
        proxyFile: m.originalFile,
      });
      return;
    }

    const proxyFile = info.kind === "video" ? "proxy.mp4" : "proxy.m4a";
    const proxy = mediaPath(m, proxyFile);
    const report = (share: number) => (p: number) => {
      void updateMedia(
        id,
        { progress: Math.min(0.99, 0.02 + p * share) },
        false,
      ).catch(() => {});
    };
    if (info.kind === "video")
      await makeVideoProxy(m, src, proxy, report(0.83));
    else await makeAudioProxy(m, src, proxy, report(0.83));
    m = await updateMedia(id, { proxyFile, progress: 0.86 });

    const thumbs =
      info.kind === "video"
        ? await makeThumbs(m, proxy, mediaPath(m, "thumbs.jpg"))
        : null;
    m = await updateMedia(id, { thumbs, progress: 0.93 });

    let waveformRate: number | null = null;
    if (info.hasAudio) {
      await makeWaveform(proxy, mediaPath(m, "waveform.bin"));
      waveformRate = WAVEFORM_RATE;
    }

    const { size } = await stat(src);
    await updateMedia(id, { waveformRate, size, status: "ready", progress: 1 });
  } catch (error) {
    if (!findMedia(id)) return; // удалили во время обработки
    const message =
      error instanceof FfmpegError || error instanceof Error
        ? error.message
        : "Ошибка обработки";
    console.error(`[media ${id}]`, error);
    await updateMedia(id, { status: "error", error: message });
  }
}

/** Обработка по одному файлу за раз — ffmpeg и так занимает все ядра. */
let queue: Promise<void> = Promise.resolve();
export function enqueueProcessing(id: string): void {
  queue = queue.then(() => processOne(id));
}
