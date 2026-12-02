import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { isApiError } from "@/shared/api";
import { editorKeys, uploadMedia } from "../api/editor-api";

export interface UploadItem {
  key: string;
  name: string;
  progress: number;
  error: string | null;
}

/** Загрузка файлов в медиатеку с прогрессом по каждому. */
export function useMediaUploader() {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  const patch = (key: string, value: Partial<UploadItem>) =>
    setUploads((list) =>
      list.map((u) => (u.key === key ? { ...u, ...value } : u)),
    );

  const upload = useCallback(
    (files: Iterable<File>) => {
      for (const file of files) {
        const key = crypto.randomUUID();
        setUploads((list) => [
          ...list,
          { key, name: file.name, progress: 0, error: null },
        ]);
        uploadMedia(file, (progress) => patch(key, { progress }))
          .then(async () => {
            setUploads((list) => list.filter((u) => u.key !== key));
            await queryClient.invalidateQueries({
              queryKey: editorKeys.media(),
            });
          })
          .catch((error: unknown) =>
            patch(key, {
              error: isApiError(error) ? error.message : "Не удалось загрузить",
            }),
          );
      }
    },
    [queryClient],
  );

  const dismiss = (key: string) =>
    setUploads((list) => list.filter((u) => u.key !== key));

  return { uploads, upload, dismiss };
}

export type MediaUploader = ReturnType<typeof useMediaUploader>;

/** Файлы, брошенные в окно; возвращает «тащат файл над окном». */
export function useWindowFileDrop(onFiles: (files: File[]) => void): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes("Files") ?? false;
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth++;
      setActive(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setActive(false);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setActive(false);
      onFiles([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFiles]);

  return active;
}
