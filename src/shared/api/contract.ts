import { z } from "zod";

/*
 * Контракт нарезки между фронтом и локальным сервером (server/).
 * Медиатека, проекты и экспорт — в media-contract.ts, export-contract.ts,
 * модель проекта — в shared/editor/project.ts.
 * Один источник правды: сервер валидирует запросы этими же схемами.
 */

/** Максимальная длина фрагмента, секунды. */
export const MAX_CLIP_SECONDS = 600;
/** Минимальная длина фрагмента, секунды. */
export const MIN_CLIP_SECONDS = 0.5;

export const QUALITIES = [2160, 1440, 1080, 720, 480] as const;
export type Quality = (typeof QUALITIES)[number];

export const CLIP_FORMATS = ["mp4", "mp3"] as const;
export type ClipFormat = (typeof CLIP_FORMATS)[number];

export const videoInfoSchema = z.object({
  id: z.string(),
  title: z.string(),
  channel: z.string().nullable(),
  /** Длительность ролика, секунды; у трансляций — `null`. */
  duration: z.number().nullable(),
  thumbnail: z.string().nullable(),
  /** Максимальная доступная высота кадра. */
  maxHeight: z.number().nullable(),
  isLive: z.boolean(),
});
export type VideoInfo = z.infer<typeof videoInfoSchema>;

export const createClipSchema = z
  .object({
    url: z.string().min(1),
    start: z.number().min(0),
    end: z.number().positive(),
    format: z.enum(CLIP_FORMATS),
    quality: z.literal(QUALITIES),
  })
  .refine((clip) => clip.end - clip.start >= MIN_CLIP_SECONDS, {
    message: "Конец должен быть позже начала",
    path: ["end"],
  })
  .refine((clip) => clip.end - clip.start <= MAX_CLIP_SECONDS, {
    message: "Фрагмент слишком длинный",
    path: ["end"],
  });
export type CreateClipRequest = z.infer<typeof createClipSchema>;

export const clipSchema = z.object({
  id: z.string(),
  filename: z.string(),
  format: z.enum(CLIP_FORMATS),
  size: z.number(),
  start: z.number(),
  end: z.number(),
});
export type Clip = z.infer<typeof clipSchema>;

export const API_ERROR_CODES = [
  "invalid_request",
  "invalid_url",
  "video_unavailable",
  "private_video",
  "age_restricted",
  "bot_check",
  "live_not_supported",
  "format_unavailable",
  "out_of_range",
  "download_failed",
  "clip_not_found",
  "media_not_found",
  "unsupported_media",
  "media_in_use",
  "project_not_found",
  "export_failed",
  "export_not_found",
  "network",
  "server_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(API_ERROR_CODES),
    message: z.string(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

export const clipFileUrl = (id: string, download = false) =>
  `/api/clips/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`;
