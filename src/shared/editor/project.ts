import { z } from "zod";

/*
 * Модель проекта видеоредактора. Один источник правды для фронта (превью,
 * таймлайн) и сервера (валидация сохранения, сборка экспорта в ffmpeg).
 *
 * Время — секунды (float). Координаты трансформации — доли кадра: x/y — центр
 * клипа (0..1), scale — множитель к размеру «вписать в кадр».
 */

export const FPS = 30;

export const ASPECTS = ["16:9", "9:16", "1:1"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const ASPECT_LABELS: Record<Aspect, string> = {
  "16:9": "16:9 · YouTube",
  "9:16": "9:16 · Shorts, Reels",
  "1:1": "1:1 · Квадрат",
};

/** Размер кадра по короткой стороне: 1080 → 1920×1080 для 16:9. */
export function frameSize(aspect: Aspect, shortSide: number) {
  const long = Math.round((shortSide * 16) / 9 / 2) * 2;
  switch (aspect) {
    case "16:9":
      return { width: long, height: shortSide };
    case "9:16":
      return { width: shortSide, height: long };
    case "1:1":
      return { width: shortSide, height: shortSide };
  }
}

export const transformSchema = z.object({
  x: z.number(),
  y: z.number(),
  scale: z.number().positive(),
  opacity: z.number().min(0).max(1),
});
export type Transform = z.infer<typeof transformSchema>;

export const TRANSITION_TYPES = [
  "fade",
  "fadeblack",
  "fadewhite",
  "wipeleft",
  "slideleft",
] as const;
export type TransitionType = (typeof TRANSITION_TYPES)[number];

export const TRANSITION_LABELS: Record<TransitionType, string> = {
  fade: "Перетекание",
  fadeblack: "Через чёрное",
  fadewhite: "Через белое",
  wipeleft: "Шторка",
  slideleft: "Сдвиг",
};

export const transitionSchema = z.object({
  type: z.enum(TRANSITION_TYPES),
  duration: z.number().positive(),
});
export type Transition = z.infer<typeof transitionSchema>;

export const FONTS = [
  { id: "inter", label: "Inter", family: "Inter Variable" },
  { id: "montserrat", label: "Montserrat", family: "Montserrat Variable" },
  { id: "oswald", label: "Oswald", family: "Oswald Variable" },
  {
    id: "playfair",
    label: "Playfair Display",
    family: "Playfair Display Variable",
  },
  { id: "caveat", label: "Caveat", family: "Caveat Variable" },
] as const;
export type FontId = (typeof FONTS)[number]["id"];
const FONT_IDS = FONTS.map((f) => f.id) as [FontId, ...FontId[]];

export const MEDIA_KINDS = ["video", "audio", "image"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

const clipBase = {
  id: z.string(),
  trackId: z.string(),
  /** Начало на таймлайне. */
  start: z.number().min(0),
  /** Длительность на таймлайне. */
  duration: z.number().positive(),
  transform: transformSchema,
  /** Плавное появление/исчезновение картинки, секунды. */
  fadeIn: z.number().min(0),
  fadeOut: z.number().min(0),
};

export const mediaClipSchema = z.object({
  ...clipBase,
  type: z.literal("media"),
  mediaId: z.string(),
  mediaKind: z.enum(MEDIA_KINDS),
  /** Точка входа в исходнике, секунды. */
  in: z.number().min(0),
  /** 0..2, 1 — исходная громкость. */
  volume: z.number().min(0).max(2),
  audioFadeIn: z.number().min(0),
  audioFadeOut: z.number().min(0),
  /** Переход с предыдущего клипа основной дорожки. */
  transition: transitionSchema.nullable(),
});
export type MediaClip = z.infer<typeof mediaClipSchema>;

export const textStyleSchema = z.object({
  font: z.enum(FONT_IDS),
  /** Кегль в пикселях кадра с короткой стороной 1080. */
  size: z.number().positive(),
  color: z.string(),
  bold: z.boolean(),
  strokeColor: z.string(),
  strokeWidth: z.number().min(0),
  background: z.string().nullable(),
  align: z.enum(["left", "center", "right"]),
});
export type TextStyle = z.infer<typeof textStyleSchema>;

export const textClipSchema = z.object({
  ...clipBase,
  type: z.literal("text"),
  text: z.string(),
  style: textStyleSchema,
});
export type TextClip = z.infer<typeof textClipSchema>;

export const clipSchema = z.discriminatedUnion("type", [
  mediaClipSchema,
  textClipSchema,
]);
export type Clip = z.infer<typeof clipSchema>;

/** overlay — видео/картинки/текст поверх; main — магнитная основная; audio — звук. */
export const TRACK_KINDS = ["overlay", "main", "audio"] as const;
export type TrackKind = (typeof TRACK_KINDS)[number];

export const trackSchema = z.object({
  id: z.string(),
  kind: z.enum(TRACK_KINDS),
  muted: z.boolean(),
  hidden: z.boolean(),
});
export type Track = z.infer<typeof trackSchema>;

export const projectSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(200),
  aspect: z.enum(ASPECTS),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** Сверху вниз: дорожки наложения (верхняя — поверх всех), основная, звук. */
  tracks: z.array(trackSchema).min(1),
  clips: z.array(clipSchema),
});
export type Project = z.infer<typeof projectSchema>;

export const projectSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  aspect: z.enum(ASPECTS),
  updatedAt: z.string(),
  duration: z.number(),
  clipCount: z.number(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(200),
  aspect: z.enum(ASPECTS),
});
export type CreateProjectRequest = z.infer<typeof createProjectSchema>;

export const DEFAULT_TRANSFORM: Transform = {
  x: 0.5,
  y: 0.5,
  scale: 1,
  opacity: 1,
};
export const OVERLAY_TRANSFORM: Transform = {
  x: 0.72,
  y: 0.28,
  scale: 0.45,
  opacity: 1,
};
export const TEXT_TRANSFORM: Transform = {
  x: 0.5,
  y: 0.82,
  scale: 1,
  opacity: 1,
};

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: "montserrat",
  size: 72,
  color: "#ffffff",
  bold: true,
  strokeColor: "#000000",
  strokeWidth: 6,
  background: null,
  align: "center",
};

/** Длительность картинки и текста при добавлении. */
export const DEFAULT_STILL_DURATION = 5;
export const DEFAULT_TRANSITION_DURATION = 0.5;
/** Кратчайший клип после обрезки. */
export const MIN_CLIP_DURATION = 0.1;
