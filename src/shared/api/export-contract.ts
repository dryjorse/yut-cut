import { z } from "zod";

export const EXPORT_RESOLUTIONS = [1440, 1080, 720] as const;
export type ExportResolution = (typeof EXPORT_RESOLUTIONS)[number];

export const EXPORT_FPS = [60, 30] as const;
export type ExportFps = (typeof EXPORT_FPS)[number];

export const createExportSchema = z.object({
  projectId: z.string(),
  resolution: z.literal(EXPORT_RESOLUTIONS),
  fps: z.literal(EXPORT_FPS).default(30),
  /** clipId → PNG кадра с текстом (data:image/png;base64,…), нарисованный превью. */
  texts: z.record(z.string(), z.string()),
});
export type CreateExportRequest = z.infer<typeof createExportSchema>;

export const EXPORT_STATUSES = ["running", "done", "error"] as const;

export const exportJobSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  status: z.enum(EXPORT_STATUSES),
  progress: z.number(),
  error: z.string().nullable(),
  filename: z.string(),
  size: z.number().nullable(),
});
export type ExportJob = z.infer<typeof exportJobSchema>;

export const exportFileUrl = (id: string, download = false) =>
  `/api/exports/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`;
