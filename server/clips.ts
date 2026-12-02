import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Clip, CreateClipRequest } from "../src/shared/api/contract.ts";
import { formatTimeForFilename } from "../src/shared/lib/time.ts";
import { CLIP_TTL_MS, CLIPS_DIR } from "./config.ts";
import { ClipError } from "./errors.ts";
import { safeFilename } from "./filename.ts";
import { getVideoInfo } from "./video-info.ts";
import { runYtDlp } from "./ytdlp.ts";

export interface StoredClip extends Clip {
  path: string;
  dir: string;
  createdAt: number;
}

const clips = new Map<string, StoredClip>();

export const getClip = (id: string) => clips.get(id);

const AVC_MAX_HEIGHT = 1080;

const REENCODE_ARGS =
  "-c:v libx264 -preset veryfast -crf 15 -pix_fmt yuv420p -c:a aac -b:a 192k";

const videoSelector = (height: number) => {
  const anyCodec = [`bv*[height<=${height}]+ba`, `b[height<=${height}]`, "b"];
  if (height > AVC_MAX_HEIGHT) return anyCodec.join("/");
  return [`bv*[height<=${height}][vcodec^=avc1]+ba[ext=m4a]`, ...anyCodec].join(
    "/",
  );
};

export async function createClip(
  request: CreateClipRequest & { url: string },
  signal?: AbortSignal,
): Promise<Clip> {
  const info = await getVideoInfo(request.url);
  if (info.isLive) {
    throw new ClipError(
      "live_not_supported",
      "Идущие трансляции не поддерживаются",
      422,
    );
  }
  if (info.duration !== null && request.start >= info.duration) {
    throw new ClipError("out_of_range", "Начало за пределами ролика", 422);
  }
  const end =
    info.duration === null ? request.end : Math.min(request.end, info.duration);

  const id = randomUUID();
  const dir = join(CLIPS_DIR, id);
  await mkdir(dir, { recursive: true });

  const formatArgs =
    request.format === "mp3"
      ? ["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "0"]
      : [
          "-f",
          videoSelector(request.quality),
          "--merge-output-format",
          "mp4",
          "--downloader-args",
          `ffmpeg_o:${REENCODE_ARGS}`,
        ];

  try {
    await runYtDlp(
      [
        ...formatArgs,
        "--download-sections",
        `*${request.start}-${end}`,
        "--force-keyframes-at-cuts",
        "-o",
        join(dir, "clip.%(ext)s"),
      ],
      request.url,
      { signal },
    );

    const file = (await readdir(dir)).find(
      (name) => name === `clip.${request.format}`,
    );
    if (!file)
      throw new ClipError("download_failed", "yt-dlp не создал файл", 502);

    const path = join(dir, file);
    const { size } = await stat(path);
    const range = `${formatTimeForFilename(request.start)}-${formatTimeForFilename(end)}`;

    const clip: StoredClip = {
      id,
      filename: `${safeFilename(info.title, "clip")} [${range}].${request.format}`,
      format: request.format,
      size,
      start: request.start,
      end,
      path,
      dir,
      createdAt: Date.now(),
    };
    clips.set(id, clip);

    const {
      path: _path,
      dir: _dir,
      createdAt: _createdAt,
      ...publicClip
    } = clip;
    return publicClip;
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

/** Удаляет фрагменты старше CLIP_TTL_MS. */
export async function sweepClips(): Promise<void> {
  const now = Date.now();
  for (const clip of clips.values()) {
    if (now - clip.createdAt < CLIP_TTL_MS) continue;
    clips.delete(clip.id);
    // Занятый файл (Windows) — не страшно: уберётся при следующем запуске.
    await rm(clip.dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Старт сервера: файлы прошлых запусков без записей в памяти — удаляем.
 * По возможности: в Windows занятый файл (его ещё отдают браузеру, держит
 * антивирус) не удаляется (EPERM/EBUSY) — из-за этого сервер не падает,
 * остатки уберутся при следующем запуске.
 */
export async function resetClipsDir(): Promise<void> {
  await rm(CLIPS_DIR, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 200,
  }).catch((error: unknown) => {
    console.warn("Не удалось очистить .clips — пропускаю:", error);
  });
  await mkdir(CLIPS_DIR, { recursive: true });
}
