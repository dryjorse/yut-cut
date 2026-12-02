import { spawn } from "node:child_process";
import { FFMPEG_PATH, YT_DLP_PATH, YT_DLP_TIMEOUT_MS } from "./config.ts";
import { ClipError, errorFromYtDlp } from "./errors.ts";

/** Общие флаги: YouTube требует JS-рантайм — отдаём тот же Node, что крутит сервер. */
const BASE_ARGS = [
  "--js-runtimes",
  `node:${process.execPath}`,
  "--no-warnings",
  "--no-playlist",
  "--no-progress",
  "--ffmpeg-location",
  FFMPEG_PATH,
];

export interface RunOptions {
  signal?: AbortSignal;
}

/** Запускает yt-dlp; URL всегда идёт после `--`, чтобы не стать флагом. */
export function runYtDlp(
  args: string[],
  url: string,
  { signal }: RunOptions = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(YT_DLP_PATH, [...BASE_ARGS, ...args, "--", url], {
      windowsHide: true,
      signal,
      timeout: YT_DLP_TIMEOUT_MS,
    });

    const stdout: Buffer[] = [];
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (error) => {
      if (error.name === "AbortError") {
        reject(new ClipError("download_failed", "Запрос отменён", 400));
        return;
      }
      reject(
        new ClipError(
          "server_error",
          `Не удалось запустить yt-dlp: ${error.message}`,
          500,
        ),
      );
    });

    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(stdout).toString("utf8"));
      else reject(errorFromYtDlp(stderr));
    });
  });
}
