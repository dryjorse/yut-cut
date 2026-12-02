import { serve } from "@hono/node-server";
import { Hono } from "hono";
import type { ApiErrorBody } from "../src/shared/api/contract.ts";
import { resetClipsDir, sweepClips } from "./clips.ts";
import { PORT, YT_DLP_PATH } from "./config.ts";
import { ClipError } from "./errors.ts";
import { enqueueProcessing } from "./media/process.ts";
import { loadMedia } from "./media/store.ts";
import { initProjects } from "./projects/store.ts";
import { sweepExports } from "./render/export-jobs.ts";
import { cutterRoutes } from "./routes/cutter.ts";
import { exportRoutes } from "./routes/exports.ts";
import { mediaRoutes } from "./routes/media.ts";
import { projectRoutes } from "./routes/projects.ts";

const app = new Hono()
  .basePath("/api")
  .route("/", cutterRoutes)
  .route("/media", mediaRoutes)
  .route("/projects", projectRoutes)
  .route("/exports", exportRoutes);

app.onError((error, c) => {
  const known =
    error instanceof ClipError
      ? error
      : new ClipError(
          "server_error",
          error.message || "Внутренняя ошибка",
          500,
        );
  if (!(error instanceof ClipError) || known.status >= 500)
    console.error(error);
  const body: ApiErrorBody = {
    error: { code: known.code, message: known.message },
  };
  return c.json(body, known.status);
});

await resetClipsDir();
await initProjects();
await sweepExports();
// Подготовка, прерванная перезапуском, — начинаем заново.
for (const item of await loadMedia()) enqueueProcessing(item.id);

setInterval(() => void sweepClips(), 10 * 60 * 1000).unref();
setInterval(() => void sweepExports(), 60 * 60 * 1000).unref();

serve({ fetch: app.fetch, port: PORT }, ({ port }) => {
  console.log(`API: http://localhost:${port}/api  (yt-dlp: ${YT_DLP_PATH})`);
});
