import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, stat } from "node:fs/promises";
import { extname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { Hono } from "hono";
import {
  importClipSchema,
  MEDIA_ASSETS,
  type MediaAsset,
} from "../../src/shared/api/media-contract.ts";
import { getClip } from "../clips.ts";
import { ClipError } from "../errors.ts";
import { fileResponse } from "../file-response.ts";
import { enqueueProcessing } from "../media/process.ts";
import {
  addMedia,
  getMedia,
  guessKind,
  listMedia,
  mediaDir,
  mediaPath,
  removeMedia,
  toPublic,
  type StoredMedia,
} from "../media/store.ts";
import { projectsUsingMedia } from "../projects/store.ts";

const MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4a": "audio/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".bin": "application/octet-stream",
};
const mimeOf = (file: string) =>
  MIME[extname(file).toLowerCase()] ?? "application/octet-stream";

/** Расширение исходника: только буквы/цифры, чтобы имя на диске было безопасным. */
const safeExt = (name: string) => {
  const ext = extname(name).toLowerCase();
  return /^\.[a-z0-9]{1,5}$/.test(ext) ? ext : "";
};

async function createEntry(
  name: string,
  write: (path: string) => Promise<void>,
): Promise<StoredMedia> {
  const id = randomUUID();
  await mkdir(mediaDir(id), { recursive: true });
  const originalFile = `original${safeExt(name)}`;
  const entry: StoredMedia = {
    id,
    name: name.slice(0, 200) || "файл",
    kind: guessKind(name),
    status: "processing",
    progress: 0,
    error: null,
    duration: null,
    width: null,
    height: null,
    hasAudio: false,
    size: 0,
    createdAt: new Date().toISOString(),
    thumbs: null,
    waveformRate: null,
    originalFile,
    proxyFile: null,
  };
  const path = mediaPath(entry, originalFile);
  await write(path);
  entry.size = (await stat(path)).size;
  await addMedia(entry);
  enqueueProcessing(id);
  return entry;
}

export const mediaRoutes = new Hono()
  .get("/", (c) => c.json(listMedia().map(toPublic)))
  // Загрузка потоком: тело запроса — сам файл, имя — в ?name=.
  .post("/", async (c) => {
    const body = c.req.raw.body;
    if (!body) throw new ClipError("invalid_request", "Пустой файл", 400);
    const name = c.req.query("name") ?? "файл";
    const entry = await createEntry(name, (path) =>
      // Глобальный ReadableStream и node:stream/web — один класс, разные объявления типов.
      pipeline(
        Readable.fromWeb(body as NodeReadableStream<Uint8Array>),
        createWriteStream(path),
      ),
    );
    return c.json(toPublic(entry), 201);
  })
  .post("/from-clip", async (c) => {
    const parsed = importClipSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      throw new ClipError("invalid_request", "Нужен clipId", 400);
    const clip = getClip(parsed.data.clipId);
    if (!clip)
      throw new ClipError(
        "clip_not_found",
        "Фрагмент устарел — вырежьте заново",
        404,
      );
    const entry = await createEntry(clip.filename, (path) =>
      copyFile(clip.path, path),
    );
    return c.json(toPublic(entry), 201);
  })
  .delete("/:id", async (c) => {
    const item = getMedia(c.req.param("id"));
    if (c.req.query("force") !== "1") {
      const users = await projectsUsingMedia(item.id);
      if (users.length > 0) {
        throw new ClipError(
          "media_in_use",
          `Файл используется в проектах: ${users.map((n) => `«${n}»`).join(", ")}`,
          409,
        );
      }
    }
    await removeMedia(item.id);
    return c.body(null, 204);
  })
  .get("/:id/:asset", async (c) => {
    const item = getMedia(c.req.param("id"));
    const asset = c.req.param("asset") as MediaAsset;
    if (!MEDIA_ASSETS.includes(asset))
      throw new ClipError("media_not_found", "Нет такого файла", 404);

    const file =
      asset === "original"
        ? item.originalFile
        : asset === "proxy"
          ? item.proxyFile
          : asset === "thumbs"
            ? item.thumbs && "thumbs.jpg"
            : item.waveformRate && "waveform.bin";
    if (!file)
      throw new ClipError("media_not_found", "Файл ещё готовится", 404);

    const path = mediaPath(item, file);
    const { size } = await stat(path);
    return fileResponse(
      {
        path,
        size,
        mime: mimeOf(file),
        filename: asset === "original" ? item.name : undefined,
      },
      c.req.header("range"),
      c.req.query("download") === "1",
      // Файлы медиа неизменны после подготовки — кэшируем надолго.
      86400,
    );
  });
