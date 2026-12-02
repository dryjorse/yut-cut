import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  CreateExportRequest,
  ExportJob,
} from "../../src/shared/api/export-contract.ts";
import { frameSize } from "../../src/shared/editor/project.ts";
import { EXPORT_TTL_MS, EXPORTS_DIR } from "../config.ts";
import { ClipError } from "../errors.ts";
import { runFfmpeg } from "../ffmpeg.ts";
import { isSafeId, safeFilename } from "../filename.ts";
import { findMedia, mediaPath } from "../media/store.ts";
import { getProject } from "../projects/store.ts";
import { buildRenderPlan, type RenderMedia } from "./build-graph.ts";

interface StoredJob extends ExportJob {
  dir: string;
  output: string;
  createdAt: number;
}

const jobs = new Map<string, StoredJob>();

export const toPublicJob = ({
  dir: _d,
  output: _o,
  createdAt: _c,
  ...job
}: StoredJob): ExportJob => job;

export function getJob(id: string): StoredJob {
  const job = isSafeId(id) ? jobs.get(id) : undefined;
  if (!job)
    throw new ClipError(
      "export_not_found",
      "Экспорт не найден — запустите заново",
      404,
    );
  return job;
}

const PNG_PREFIX = "data:image/png;base64,";

export async function startExport(
  request: CreateExportRequest,
): Promise<ExportJob> {
  const project = await getProject(request.projectId);
  const { width, height } = frameSize(project.aspect, request.resolution);

  const media = new Map<string, RenderMedia>();
  for (const clip of project.clips) {
    if (clip.type !== "media" || media.has(clip.mediaId)) continue;
    const m = findMedia(clip.mediaId);
    if (!m)
      throw new ClipError(
        "media_not_found",
        "В проекте есть клип с удалённым файлом",
        422,
      );
    if (m.status !== "ready") {
      throw new ClipError(
        "export_failed",
        `Файл «${m.name}» ещё не подготовлен`,
        409,
      );
    }
    media.set(m.id, {
      path: mediaPath(m, m.originalFile),
      kind: m.kind,
      width: m.width,
      height: m.height,
      hasAudio: m.hasAudio,
    });
  }

  const id = randomUUID();
  const dir = join(EXPORTS_DIR, id);
  await mkdir(dir, { recursive: true });

  const textImages = new Map<string, string>();
  for (const [clipId, dataUrl] of Object.entries(request.texts)) {
    if (!isSafeId(clipId) || !dataUrl.startsWith(PNG_PREFIX)) continue;
    const file = join(dir, `text-${clipId}.png`);
    await writeFile(
      file,
      Buffer.from(dataUrl.slice(PNG_PREFIX.length), "base64"),
    );
    textImages.set(clipId, file);
  }

  let plan;
  try {
    plan = buildRenderPlan({
      project,
      media,
      textImages,
      width,
      height,
      fps: request.fps,
    });
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw new ClipError(
      "export_failed",
      error instanceof Error ? error.message : "Не удалось собрать экспорт",
      422,
    );
  }

  const script = join(dir, "graph.txt");
  await writeFile(script, plan.filter);
  const output = join(dir, "out.mp4");

  const job: StoredJob = {
    id,
    projectId: project.id,
    status: "running",
    progress: 0,
    error: null,
    filename: `${safeFilename(project.name, "video")}.mp4`,
    size: null,
    dir,
    output,
    createdAt: Date.now(),
  };
  jobs.set(id, job);

  const args = [
    ...plan.inputArgs,
    "-filter_complex_script",
    script,
    "-map",
    plan.videoLabel,
    "-map",
    plan.audioLabel,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "17",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(request.fps),
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    "-t",
    plan.duration.toFixed(3),
    output,
  ];

  runFfmpeg(args, {
    onProgress: (seconds) => {
      job.progress = Math.min(0.99, seconds / plan.duration);
    },
  }).then(
    async () => {
      job.size = (await stat(output)).size;
      job.progress = 1;
      job.status = "done";
    },
    (error: unknown) => {
      console.error(`[export ${id}]`, error);
      job.status = "error";
      job.error =
        error instanceof Error ? error.message : "ffmpeg завершился с ошибкой";
    },
  );

  return toPublicJob(job);
}

/** Удаляет экспорты старше суток (и осиротевшие каталоги после перезапуска). */
export async function sweepExports(): Promise<void> {
  await mkdir(EXPORTS_DIR, { recursive: true });
  const now = Date.now();
  for (const name of await readdir(EXPORTS_DIR)) {
    const job = jobs.get(name);
    if (job && job.status === "running") continue;
    if (job && now - job.createdAt < EXPORT_TTL_MS) continue;
    jobs.delete(name);
    await rm(join(EXPORTS_DIR, name), { recursive: true, force: true });
  }
}
