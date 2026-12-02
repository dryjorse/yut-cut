import { stat } from "node:fs/promises";
import { Hono } from "hono";
import { createExportSchema } from "../../src/shared/api/export-contract.ts";
import { ClipError } from "../errors.ts";
import { fileResponse } from "../file-response.ts";
import { getJob, startExport, toPublicJob } from "../render/export-jobs.ts";

export const exportRoutes = new Hono()
  .post("/", async (c) => {
    const parsed = createExportSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      throw new ClipError(
        "invalid_request",
        "Неверные параметры экспорта",
        400,
      );
    return c.json(await startExport(parsed.data), 201);
  })
  .get("/:id", (c) => c.json(toPublicJob(getJob(c.req.param("id")))))
  .get("/:id/file", async (c) => {
    const job = getJob(c.req.param("id"));
    if (job.status !== "done")
      throw new ClipError("export_not_found", "Экспорт ещё не готов", 409);
    const { size } = await stat(job.output);
    return fileResponse(
      { path: job.output, size, mime: "video/mp4", filename: job.filename },
      c.req.header("range"),
      c.req.query("download") === "1",
    );
  });
