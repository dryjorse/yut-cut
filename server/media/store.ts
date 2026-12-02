import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { extname, join } from "node:path";
import type { Media } from "../../src/shared/api/media-contract.ts";
import type { MediaKind } from "../../src/shared/editor/project.ts";
import { MEDIA_DIR } from "../config.ts";
import { ClipError } from "../errors.ts";
import { isSafeId } from "../filename.ts";

/** Внутренняя запись: публичные поля + имена файлов на диске. */
export interface StoredMedia extends Media {
  originalFile: string;
  proxyFile: string | null;
}

const media = new Map<string, StoredMedia>();

export const mediaDir = (id: string) => join(MEDIA_DIR, id);
export const mediaPath = (m: StoredMedia, file: string) =>
  join(mediaDir(m.id), file);

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp"]);
const AUDIO_EXT = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
  ".oga",
  ".flac",
  ".opus",
  ".wma",
]);

/** Предварительный тип по расширению — до ffprobe, для иконки в медиатеке. */
export function guessKind(filename: string): MediaKind {
  const ext = extname(filename).toLowerCase();
  if (IMAGE_EXT.has(ext)) return "image";
  if (AUDIO_EXT.has(ext)) return "audio";
  return "video";
}

export function toPublic(m: StoredMedia): Media {
  const { originalFile: _o, proxyFile: _p, ...rest } = m;
  return rest;
}

export async function loadMedia(): Promise<StoredMedia[]> {
  await mkdir(MEDIA_DIR, { recursive: true });
  const interrupted: StoredMedia[] = [];
  for (const id of await readdir(MEDIA_DIR)) {
    try {
      const raw = await readFile(join(mediaDir(id), "meta.json"), "utf8");
      // meta.json пишет только этот модуль — форма известна.
      const item = JSON.parse(raw) as StoredMedia;
      media.set(item.id, item);
      if (item.status === "processing") interrupted.push(item);
    } catch {
      // Недописанная загрузка без meta.json — удаляем.
      await rm(mediaDir(id), { recursive: true, force: true });
    }
  }
  return interrupted;
}

export const listMedia = () =>
  [...media.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function getMedia(id: string): StoredMedia {
  const item = isSafeId(id) ? media.get(id) : undefined;
  if (!item)
    throw new ClipError("media_not_found", "Файл не найден в медиатеке", 404);
  return item;
}

export const findMedia = (id: string) => media.get(id);

/** Обновить запись в памяти; persist — записать meta.json (атомарно). */
export async function updateMedia(
  id: string,
  patch: Partial<StoredMedia>,
  persist = true,
): Promise<StoredMedia> {
  const current = media.get(id);
  if (!current) throw new ClipError("media_not_found", "Файл удалён", 404);
  const next = { ...current, ...patch };
  media.set(id, next);
  if (persist) await writeMeta(next);
  return next;
}

export async function addMedia(item: StoredMedia): Promise<void> {
  media.set(item.id, item);
  await writeMeta(item);
}

async function writeMeta(item: StoredMedia) {
  const file = join(mediaDir(item.id), "meta.json");
  await writeFile(`${file}.tmp`, JSON.stringify(item, null, 2));
  await rename(`${file}.tmp`, file);
}

export async function removeMedia(id: string): Promise<void> {
  media.delete(id);
  await rm(mediaDir(id), { recursive: true, force: true });
}
