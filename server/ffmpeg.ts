import { spawn } from "node:child_process";
import { FFMPEG_PATH, FFPROBE_PATH } from "./config.ts";

export class FfmpegError extends Error {
  readonly stderr: string;
  constructor(message: string, stderr: string) {
    super(message);
    this.name = "FfmpegError";
    this.stderr = stderr;
  }
}

export interface FfmpegOptions {
  /** Секунды обработанного выхода (из -progress). */
  onProgress?: (seconds: number) => void;
  /** Собрать stdout (сырые данные, например PCM для волны). */
  captureStdout?: boolean;
  signal?: AbortSignal;
}

/** Последняя содержательная строка stderr — для сообщения об ошибке. */
const lastLine = (stderr: string) =>
  stderr.trim().split(/\r?\n/).filter(Boolean).at(-1) ??
  "ffmpeg завершился с ошибкой";

export function runFfmpeg(
  args: string[],
  options: FfmpegOptions = {},
): Promise<Buffer> {
  const { onProgress, captureStdout, signal } = options;
  const progressArgs =
    onProgress && !captureStdout ? ["-progress", "pipe:1", "-nostats"] : [];
  const fullArgs = [
    "-hide_banner",
    "-y",
    "-loglevel",
    "error",
    ...progressArgs,
    ...args,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG_PATH, fullArgs, { windowsHide: true, signal });
    const chunks: Buffer[] = [];
    let stderr = "";
    let pending = "";

    child.stdout.on("data", (chunk: Buffer) => {
      if (captureStdout) {
        chunks.push(chunk);
        return;
      }
      if (!onProgress) return;
      pending += chunk.toString("utf8");
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const match = /^out_time_us=(\d+)/.exec(line.trim());
        if (match) onProgress(Number(match[1]) / 1e6);
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-8000);
    });
    child.on("error", (error) =>
      reject(new FfmpegError(error.message, stderr)),
    );
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new FfmpegError(lastLine(stderr), stderr));
    });
  });
}

export function runFfprobe(file: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      FFPROBE_PATH,
      [
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        file,
      ],
      { windowsHide: true },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on(
      "data",
      (chunk: Buffer) => (stdout += chunk.toString("utf8")),
    );
    child.stderr.on(
      "data",
      (chunk: Buffer) => (stderr += chunk.toString("utf8")),
    );
    child.on("error", (error) =>
      reject(new FfmpegError(error.message, stderr)),
    );
    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new FfmpegError(
            lastLine(stderr) || "ffprobe не смог прочитать файл",
            stderr,
          ),
        );
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new FfmpegError("ffprobe вернул не JSON", stderr));
      }
    });
  });
}
