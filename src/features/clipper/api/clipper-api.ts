import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  clipSchema,
  jsonBody,
  mediaSchema,
  requestJson,
  videoInfoSchema,
  type CreateClipRequest,
} from "@/shared/api";
import { projectSummarySchema } from "@/shared/editor/project";
import { canonicalYoutubeUrl } from "@/shared/lib/youtube-url";

export const clipperKeys = {
  all: ["clipper"] as const,
  info: (videoId: string) => [...clipperKeys.all, "info", videoId] as const,
};

/** Название, длительность и доступное качество ролика. */
export function useVideoInfo(videoId: string | null) {
  return useQuery({
    queryKey: clipperKeys.info(videoId ?? ""),
    queryFn: ({ signal }) => {
      const url = canonicalYoutubeUrl(videoId ?? "");
      return requestJson(
        `/api/info?url=${encodeURIComponent(url)}`,
        videoInfoSchema,
        { signal },
      );
    },
    enabled: videoId !== null,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

/**
 * «В редактор»: фрагмент копируется в медиатеку редактора — и всё, на
 * таймлайн его ставит сам пользователь. Возвращает, куда ведёт «Открыть»:
 * последний проект или список проектов.
 */
export function useSendToEditor() {
  return useMutation({
    mutationFn: async (clipId: string): Promise<{ openUrl: string }> => {
      await requestJson(
        "/api/media/from-clip",
        mediaSchema,
        jsonBody("POST", { clipId }),
      );
      const projects = await requestJson(
        "/api/projects",
        z.array(projectSummarySchema),
      ).catch(() => []);
      const latest = projects[0];
      return { openUrl: latest ? `/editor/${latest.id}` : "/editor" };
    },
  });
}

/** Нарезка фрагмента: сервер отвечает, когда файл готов. */
export function useCreateClip() {
  return useMutation({
    mutationFn: (request: CreateClipRequest) =>
      requestJson("/api/clips", clipSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      }),
  });
}
