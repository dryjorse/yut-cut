import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ApiErrorCode } from "../src/shared/api/contract.ts";

export class ClipError extends Error {
  readonly code: ApiErrorCode;
  readonly status: ContentfulStatusCode;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: ContentfulStatusCode,
  ) {
    super(message);
    this.name = "ClipError";
    this.code = code;
    this.status = status;
  }
}

const STDERR_RULES: [RegExp, ApiErrorCode, ContentfulStatusCode][] = [
  [/private video/i, "private_video", 403],
  [
    /confirm your age|age[- ]restricted|inappropriate for some users/i,
    "age_restricted",
    403,
  ],
  [/not a bot/i, "bot_check", 429],
  [/requested format is not available/i, "format_unavailable", 422],
  [
    /video unavailable|not available|does not exist|has been removed|incomplete youtube id/i,
    "video_unavailable",
    404,
  ],
];

/** Превращает stderr yt-dlp в ошибку с кодом контракта. */
export function errorFromYtDlp(stderr: string): ClipError {
  const lastError =
    stderr
      .split(/\r?\n/)
      .filter((line) => line.startsWith("ERROR:"))
      .at(-1)
      ?.replace(/^ERROR:\s*/, "") ??
    stderr.trim().split(/\r?\n/).at(-1) ??
    "";

  for (const [re, code, status] of STDERR_RULES) {
    if (re.test(stderr)) return new ClipError(code, lastError, status);
  }
  return new ClipError(
    "download_failed",
    lastError || "yt-dlp завершился с ошибкой",
    502,
  );
}
