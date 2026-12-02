import type { ClipFormat, Quality } from "@/shared/api";

export type OutputOption =
  "mp4-2160" | "mp4-1440" | "mp4-1080" | "mp4-720" | "mp4-480" | "mp3";

export const OUTPUT_OPTIONS: {
  value: OutputOption;
  label: string;
  sub: string;
  format: ClipFormat;
  quality: Quality;
}[] = [
  {
    value: "mp4-2160",
    label: "2160p",
    sub: "MP4 · 4K",
    format: "mp4",
    quality: 2160,
  },
  {
    value: "mp4-1440",
    label: "1440p",
    sub: "MP4 · 2K",
    format: "mp4",
    quality: 1440,
  },
  {
    value: "mp4-1080",
    label: "1080p",
    sub: "MP4",
    format: "mp4",
    quality: 1080,
  },
  { value: "mp4-720", label: "720p", sub: "MP4", format: "mp4", quality: 720 },
  { value: "mp4-480", label: "480p", sub: "MP4", format: "mp4", quality: 480 },
  { value: "mp3", label: "MP3", sub: "звук", format: "mp3", quality: 720 },
];

/** Лучшее доступное качество, не выше 1440p: 4K заметно дольше обрабатывается. */
export function defaultOutput(maxHeight: number | null): OutputOption {
  if (maxHeight !== null && maxHeight >= 1440) return "mp4-1440";
  if (maxHeight === null || maxHeight >= 1080) return "mp4-1080";
  if (maxHeight >= 720) return "mp4-720";
  return "mp4-480";
}
