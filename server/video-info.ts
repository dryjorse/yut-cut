import { z } from "zod";
import type { VideoInfo } from "../src/shared/api/contract.ts";
import { INFO_TTL_MS } from "./config.ts";
import { ClipError } from "./errors.ts";
import { runYtDlp } from "./ytdlp.ts";

/** Нужная часть ответа `yt-dlp -J`. */
const rawInfoSchema = z.object({
  id: z.string(),
  title: z.string(),
  channel: z.string().nullish(),
  uploader: z.string().nullish(),
  duration: z.number().nullish(),
  thumbnail: z.string().nullish(),
  is_live: z.boolean().nullish(),
  live_status: z.string().nullish(),
  formats: z
    .array(
      z.object({ height: z.number().nullish(), vcodec: z.string().nullish() }),
    )
    .default([]),
});

const cache = new Map<string, { info: VideoInfo; expiresAt: number }>();

export async function getVideoInfo(url: string): Promise<VideoInfo> {
  const cached = cache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.info;

  const stdout = await runYtDlp(["-J", "--skip-download"], url);
  const parsed = rawInfoSchema.safeParse(JSON.parse(stdout));
  if (!parsed.success) {
    throw new ClipError(
      "download_failed",
      "yt-dlp вернул неожиданный ответ",
      502,
    );
  }

  const raw = parsed.data;
  const heights = raw.formats
    .filter((f) => f.vcodec && f.vcodec !== "none" && f.height)
    .map((f) => f.height ?? 0);

  const info: VideoInfo = {
    id: raw.id,
    title: raw.title,
    channel: raw.channel ?? raw.uploader ?? null,
    duration: raw.duration ?? null,
    thumbnail: raw.thumbnail ?? null,
    maxHeight: heights.length ? Math.max(...heights) : null,
    isLive: raw.is_live === true || raw.live_status === "is_live",
  };

  cache.set(url, { info, expiresAt: Date.now() + INFO_TTL_MS });
  return info;
}
