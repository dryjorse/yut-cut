import { createRequire } from "node:module";
import { join } from "node:path";
import ffmpegStatic from "ffmpeg-static";

const require = createRequire(import.meta.url);

// youtube-dl-exec — CommonJS без типов для constants; при установке он скачивает
// свежий yt-dlp(.exe) в свой каталог bin/. Форма объекта проверена по исходнику.
const ytdlExec = require("youtube-dl-exec") as {
  constants: { YOUTUBE_DL_PATH: string };
};

export const PORT = Number(process.env.API_PORT ?? 8787);

/** Пути к бинарникам; переменными окружения можно подставить системные. */
export const YT_DLP_PATH =
  process.env.YT_DLP_PATH ?? ytdlExec.constants.YOUTUBE_DL_PATH;
export const FFMPEG_PATH = process.env.FFMPEG_PATH ?? ffmpegStatic ?? "ffmpeg";
// @ffprobe-installer ставит ffprobe под текущую платформу; типы в стиле `export =`.
const ffprobeInstaller = require("@ffprobe-installer/ffprobe") as {
  path: string;
};
export const FFPROBE_PATH = process.env.FFPROBE_PATH ?? ffprobeInstaller.path;

/** Каталог готовых фрагментов (в .gitignore), чистится при старте. */
export const CLIPS_DIR = join(process.cwd(), ".clips");
/** Сколько хранится готовый фрагмент. */
export const CLIP_TTL_MS = 60 * 60 * 1000;
/** Сколько живёт кэш метаданных ролика. */
export const INFO_TTL_MS = 10 * 60 * 1000;
/** Предел на один запуск yt-dlp. */
export const YT_DLP_TIMEOUT_MS = 90 * 60 * 1000;

/** Постоянные данные редактора: медиатека, проекты, экспорты (в .gitignore). */
export const DATA_DIR = process.env.DATA_DIR ?? join(process.cwd(), "data");
export const MEDIA_DIR = join(DATA_DIR, "media");
export const PROJECTS_DIR = join(DATA_DIR, "projects");
export const EXPORTS_DIR = join(DATA_DIR, "exports");
/** Сколько хранится готовый экспорт. */
export const EXPORT_TTL_MS = 24 * 60 * 60 * 1000;
