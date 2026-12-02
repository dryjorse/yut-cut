import { FileAudio, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { mediaAssetUrl, type Media } from "@/shared/api";
import { formatTime } from "@/shared/lib/time";
import { Button } from "@/shared/ui";
import { editorActions } from "../../model/actions";
import { getEditor } from "../../model/editor-store";

export interface MediaPreviewDialogProps {
  /** Что показываем; null — окно закрыто. */
  media: Media | null;
  onClose: () => void;
}

const KIND_LABELS: Record<Media["kind"], string> = {
  video: "Видео",
  audio: "Звук",
  image: "Картинка",
};

const formatSize = (bytes: number) =>
  `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;

/**
 * Просмотр файла из медиатеки на нативном <dialog>: фокус, Esc и затемнение —
 * браузер. Клик по затемнению закрывает окно.
 */
export function MediaPreviewDialog({
  media,
  onClose,
}: MediaPreviewDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (media && !dialog.open) {
      getEditor().setPlaying(false);
      dialog.showModal();
    } else if (!media && dialog.open) {
      dialog.close();
    }
  }, [media]);

  const meta = media && [
    KIND_LABELS[media.kind],
    media.duration !== null && formatTime(media.duration),
    media.width && media.height && `${media.width}×${media.height}`,
    formatSize(media.size),
  ];

  return (
    <dialog
      ref={ref}
      aria-label={media ? `Просмотр «${media.name}»` : "Просмотр"}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto w-full max-w-4xl overflow-hidden rounded-panel border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70"
    >
      {media && (
        <div className="flex flex-col">
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold" title={media.name}>
                {media.name}
              </h2>
              <p className="font-mono text-2xs text-fg-muted">
                {meta?.filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Закрыть"
              onClick={() => ref.current?.close()}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </header>

          <div className="bg-black">
            {media.kind === "video" && (
              <video
                key={media.id}
                src={mediaAssetUrl(media.id, "proxy")}
                controls
                autoPlay
                playsInline
                className="aspect-video w-full object-contain"
              />
            )}
            {media.kind === "image" && (
              <img
                src={mediaAssetUrl(media.id, "proxy")}
                alt={media.name}
                className="aspect-video w-full object-contain"
              />
            )}
            {media.kind === "audio" && (
              <div className="flex flex-col items-center gap-4 px-6 py-10">
                <FileAudio className="size-12 text-clip-wave" aria-hidden />
                <audio
                  key={media.id}
                  src={mediaAssetUrl(media.id, "proxy")}
                  controls
                  autoPlay
                  className="w-full"
                />
              </div>
            )}
          </div>

          <footer className="flex justify-end gap-2 border-t border-line px-4 py-3">
            <Button variant="secondary" onClick={() => ref.current?.close()}>
              Закрыть
            </Button>
            <Button
              onClick={() => {
                editorActions.addMedia(media);
                ref.current?.close();
              }}
            >
              <Plus className="size-4" aria-hidden />
              Добавить на таймлайн
            </Button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
