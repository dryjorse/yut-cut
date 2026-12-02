import { Hono } from "hono";
import { createClipSchema } from "../../src/shared/api/contract.ts";
import {
  canonicalYoutubeUrl,
  parseYoutubeUrl,
} from "../../src/shared/lib/youtube-url.ts";
import { createClip, getClip } from "../clips.ts";
import { ClipError } from "../errors.ts";
import { fileResponse } from "../file-response.ts";
import { getVideoInfo } from "../video-info.ts";

/** Принимаем только YouTube и приводим ссылку к канонической. */
function youtubeUrlOrThrow(input: unknown): string {
  const link = typeof input === "string" ? parseYoutubeUrl(input) : null;
  if (!link)
    throw new ClipError("invalid_url", "Это не ссылка на ролик YouTube", 400);
  return canonicalYoutubeUrl(link.videoId);
}

const MIME = { mp4: "video/mp4", mp3: "audio/mpeg" } as const;

export const cutterRoutes = new Hono()
  .get("/info", async (c) => {
    const url = youtubeUrlOrThrow(c.req.query("url"));
    return c.json(await getVideoInfo(url));
  })
  .post("/clips", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = createClipSchema.safeParse(body);
    if (!parsed.success) {
      throw new ClipError(
        "invalid_request",
        parsed.error.issues[0]?.message ?? "Неверный запрос",
        400,
      );
    }
    const url = youtubeUrlOrThrow(parsed.data.url);
    return c.json(
      await createClip({ ...parsed.data, url }, c.req.raw.signal),
      201,
    );
  })
  .get("/clips/:id/file", (c) => {
    const clip = getClip(c.req.param("id"));
    if (!clip)
      throw new ClipError(
        "clip_not_found",
        "Фрагмент устарел — вырежьте заново",
        404,
      );
    return fileResponse(
      {
        path: clip.path,
        size: clip.size,
        mime: MIME[clip.format],
        filename: clip.filename,
      },
      c.req.header("range"),
      c.req.query("download") === "1",
    );
  });
