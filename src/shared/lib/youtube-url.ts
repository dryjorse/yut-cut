import { parseTime } from "./time";

export interface YoutubeLink {
  videoId: string;
  /** Отметка `?t=` / `&start=` из ссылки, секунды. */
  start: number | null;
}

const VIDEO_ID_RE = /^[\w-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/** Пути вида /shorts/ID, /live/ID, /embed/ID, /v/ID. */
const PATH_ID_RE = /^\/(?:shorts|live|embed|v)\/([\w-]{11})(?:[/?#]|$)/;

function toUrl(input: string): URL | null {
  const value = input.trim();
  if (!value) return null;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
}

function readStart(url: URL): number | null {
  const raw = url.searchParams.get("t") ?? url.searchParams.get("start");
  if (!raw) return null;
  // «t=90» без единиц — секунды; «t=1m30s» — как в YouTube.
  return parseTime(raw);
}

/** Достаёт id ролика и отметку времени из любой ссылки YouTube. */
export function parseYoutubeUrl(input: string): YoutubeLink | null {
  const url = toUrl(input);
  if (!url || !/^https?:$/.test(url.protocol)) return null;

  const host = url.hostname.toLowerCase();
  let videoId: string | null = null;

  if (host === "youtu.be") {
    videoId = url.pathname.slice(1).split("/")[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    videoId =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : (PATH_ID_RE.exec(url.pathname)?.[1] ?? null);
  }

  if (!videoId || !VIDEO_ID_RE.test(videoId)) return null;
  return { videoId, start: readStart(url) };
}

/** Каноническая ссылка без плейлистов и лишних параметров. */
export const canonicalYoutubeUrl = (videoId: string) =>
  `https://www.youtube.com/watch?v=${videoId}`;
