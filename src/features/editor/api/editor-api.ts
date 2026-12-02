import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  ApiError,
  apiErrorSchema,
  exportJobSchema,
  jsonBody,
  mediaSchema,
  requestEmpty,
  requestJson,
  type CreateExportRequest,
  type Media,
} from "@/shared/api";
import {
  projectSchema,
  projectSummarySchema,
  type CreateProjectRequest,
  type Project,
} from "@/shared/editor/project";

export const editorKeys = {
  all: ["editor"] as const,
  media: () => [...editorKeys.all, "media"] as const,
  projects: () => [...editorKeys.all, "projects"] as const,
  project: (id: string) => [...editorKeys.all, "project", id] as const,
  exportJob: (id: string) => [...editorKeys.all, "export", id] as const,
};

/* ---------- медиатека ---------- */

export function useMediaList() {
  return useQuery({
    queryKey: editorKeys.media(),
    queryFn: ({ signal }) =>
      requestJson("/api/media", z.array(mediaSchema), { signal }),
    // Пока что-то готовится — опрашиваем прогресс.
    refetchInterval: (query) =>
      query.state.data?.some((m) => m.status === "processing") ? 1000 : false,
  });
}

/** Загрузка через XHR — у fetch нет прогресса отправки. */
export function uploadMedia(
  file: File,
  onProgress: (share: number) => void,
): Promise<Media> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/media?name=${encodeURIComponent(file.name)}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onerror = () =>
      reject(new ApiError("network", "Нет связи с сервером", 0));
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // тело не JSON — разберём как ошибку ниже
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        const parsed = mediaSchema.safeParse(body);
        if (parsed.success) resolve(parsed.data);
        else
          reject(
            new ApiError(
              "server_error",
              "Неожиданный ответ сервера",
              xhr.status,
            ),
          );
        return;
      }
      const error = apiErrorSchema.safeParse(body);
      reject(
        error.success
          ? new ApiError(
              error.data.error.code,
              error.data.error.message,
              xhr.status,
            )
          : new ApiError("server_error", `HTTP ${xhr.status}`, xhr.status),
      );
    };
    xhr.send(file);
  });
}

export function useDeleteMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) =>
      requestEmpty(
        `/api/media/${encodeURIComponent(id)}${force ? "?force=1" : ""}`,
        {
          method: "DELETE",
        },
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: editorKeys.media() }),
  });
}

/* ---------- проекты ---------- */

export function useProjects() {
  return useQuery({
    queryKey: editorKeys.projects(),
    queryFn: ({ signal }) =>
      requestJson("/api/projects", z.array(projectSummarySchema), { signal }),
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: editorKeys.project(id),
    queryFn: ({ signal }) =>
      requestJson(`/api/projects/${encodeURIComponent(id)}`, projectSchema, {
        signal,
      }),
    // Редактор — единственный владелец проекта, пока открыт: не перезапрашиваем.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateProjectRequest) =>
      requestJson("/api/projects", projectSchema, jsonBody("POST", request)),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: editorKeys.projects() }),
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      requestEmpty(`/api/projects/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: editorKeys.projects() }),
  });
}

export const saveProject = (project: Project) =>
  requestJson(
    `/api/projects/${encodeURIComponent(project.id)}`,
    z.object({ updatedAt: z.string() }),
    jsonBody("PUT", project),
  );

/* ---------- экспорт ---------- */

export function useStartExport() {
  return useMutation({
    mutationFn: (request: CreateExportRequest) =>
      requestJson("/api/exports", exportJobSchema, jsonBody("POST", request)),
  });
}

export function useExportJob(id: string | null) {
  return useQuery({
    queryKey: editorKeys.exportJob(id ?? ""),
    queryFn: ({ signal }) =>
      requestJson(
        `/api/exports/${encodeURIComponent(id ?? "")}`,
        exportJobSchema,
        { signal },
      ),
    enabled: id !== null,
    refetchInterval: (query) =>
      query.state.data?.status === "running" ? 700 : false,
  });
}
