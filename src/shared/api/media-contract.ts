import { z } from "zod";
import { MEDIA_KINDS } from "../editor/project";

export const MEDIA_STATUSES = ["processing", "ready", "error"] as const;

export const mediaSchema = z.object({
  id: z.string(),
  /** Имя исходного файла. */
  name: z.string(),
  kind: z.enum(MEDIA_KINDS),
  status: z.enum(MEDIA_STATUSES),
  /** Прогресс подготовки 0..1. */
  progress: z.number(),
  error: z.string().nullable(),
  duration: z.number().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  hasAudio: z.boolean(),
  size: z.number(),
  createdAt: z.string(),
  /** Раскадровка: горизонтальная полоса из count кадров через interval секунд. */
  thumbs: z
    .object({
      count: z.number(),
      interval: z.number(),
      width: z.number(),
      height: z.number(),
    })
    .nullable(),
  /** Пиков волны в секунду (waveform.bin, по байту 0..255 на пик). */
  waveformRate: z.number().nullable(),
});
export type Media = z.infer<typeof mediaSchema>;

export const MEDIA_ASSETS = [
  "proxy",
  "original",
  "thumbs",
  "waveform",
] as const;
export type MediaAsset = (typeof MEDIA_ASSETS)[number];

export const mediaAssetUrl = (id: string, asset: MediaAsset) =>
  `/api/media/${encodeURIComponent(id)}/${asset}`;

/** Фрагмент из нарезки — в медиатеку редактора (на таймлайн не ставится). */
export const importClipSchema = z.object({ clipId: z.string() });

/** Расширения, которые принимает импорт. */
export const MEDIA_ACCEPT =
  "video/*,audio/*,image/png,image/jpeg,image/webp,.mp4,.mov,.mkv,.webm,.mp3,.wav,.m4a,.aac,.ogg,.flac,.png,.jpg,.jpeg,.webp";
