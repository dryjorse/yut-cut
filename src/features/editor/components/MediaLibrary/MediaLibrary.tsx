import { Eye, FileAudio, Plus, Trash2, Upload, X } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import {
  isApiError,
  MEDIA_ACCEPT,
  mediaAssetUrl,
  type Media,
} from "@/shared/api";
import { cn } from "@/shared/lib/cn";
import { formatTime } from "@/shared/lib/time";
import { Button, Spinner } from "@/shared/ui";
import { useDeleteMedia, useMediaList } from "../../api/editor-api";
import { createMediaClip, mediaClass } from "../../lib/timeline-ops";
import { editorActions } from "../../model/actions";
import { beginDrag } from "../../model/timeline-drag";
import type { MediaUploader } from "../../model/use-media-uploader";
import { MediaPreviewDialog } from "./MediaPreviewDialog";

export interface MediaLibraryProps {
  uploader: MediaUploader;
}

export function MediaLibrary({ uploader }: MediaLibraryProps) {
  const media = useMediaList();
  const inputRef = useRef<HTMLInputElement>(null);
  const items = media.data ?? [];
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = items.find((m) => m.id === previewId) ?? null;

  return (
    <aside
      aria-label="Медиатека"
      className="flex min-h-0 flex-1 flex-col border-e border-line bg-surface"
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <h2 className="text-control font-semibold">Медиатека</h2>
        <Button size="sm" onClick={() => inputRef.current?.click()}>
          <Upload className="size-3.5" aria-hidden />
          Импорт
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={MEDIA_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            uploader.upload([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        {uploader.uploads.map((u) => (
          <div
            key={u.key}
            className="flex items-center gap-2 rounded-field border border-line bg-canvas px-2.5 py-2 text-2xs"
          >
            {u.error ? (
              <span
                className="min-w-0 flex-1 truncate text-danger"
                title={u.error}
              >
                {u.name}: {u.error}
              </span>
            ) : (
              <>
                <Spinner className="size-3.5" />
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="font-mono text-fg-muted">
                  {Math.round(u.progress * 100)}%
                </span>
              </>
            )}
            {u.error && (
              <button
                type="button"
                aria-label="Скрыть"
                className="cursor-pointer text-fg-muted hover:text-fg"
                onClick={() => uploader.dismiss(u.key)}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        ))}

        {media.isPending && (
          <Spinner className="m-auto size-5" label="Загружаю медиатеку" />
        )}
        {!media.isPending &&
          items.length === 0 &&
          uploader.uploads.length === 0 && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border border-dashed border-line-strong p-4 text-center text-2xs text-fg-muted hover:border-brand hover:text-fg"
            >
              <Upload className="size-6" aria-hidden />
              Перетащите сюда видео, музыку или картинки — или нажмите, чтобы
              выбрать
            </button>
          )}

        <div className="grid grid-cols-2 gap-2">
          {items.map((item) => (
            <MediaCard
              key={item.id}
              media={item}
              onOpen={() => setPreviewId(item.id)}
            />
          ))}
        </div>
      </div>

      <MediaPreviewDialog media={preview} onClose={() => setPreviewId(null)} />
    </aside>
  );
}

function MediaCard({ media, onOpen }: { media: Media; onOpen: () => void }) {
  const remove = useDeleteMedia();
  const ready = media.status === "ready";

  const onPointerDown = (event: PointerEvent) => {
    if (!ready) return;
    const clip = createMediaClip(
      media,
      mediaClass(media) === "audio" ? "audio" : "main",
    );
    beginDrag(event, {
      clip,
      source: { type: "media", mediaId: media.id },
      label: media.name,
      grabOffset: 0,
      // Нажали и отпустили, не сдвигая, — открыть просмотр.
      onClick: onOpen,
    });
  };

  const onDelete = async () => {
    if (!window.confirm(`Удалить «${media.name}» из медиатеки?`)) return;
    try {
      await remove.mutateAsync({ id: media.id, force: false });
    } catch (error) {
      if (
        isApiError(error) &&
        error.code === "media_in_use" &&
        window.confirm(
          `${error.message}. Всё равно удалить? Клипы с ним перестанут показываться.`,
        )
      ) {
        await remove.mutateAsync({ id: media.id, force: true });
      }
    }
  };

  return (
    <div
      className={cn(
        "group/card relative flex touch-none flex-col overflow-hidden rounded-field border border-line bg-canvas select-none",
        ready
          ? "cursor-grab hover:border-line-strong active:cursor-grabbing"
          : "cursor-default",
      )}
      onPointerDown={onPointerDown}
      title={
        ready
          ? `${media.name} — нажмите для просмотра, перетащите на таймлайн`
          : media.name
      }
    >
      <div className="grid aspect-video place-items-center overflow-hidden bg-black">
        <MediaPreview media={media} />
      </div>
      <div className="flex items-center gap-1 px-1.5 py-1">
        <span className="min-w-0 flex-1 truncate text-2xs">{media.name}</span>
        {media.duration !== null && (
          <span className="font-mono text-2xs text-fg-muted">
            {formatTime(media.duration)}
          </span>
        )}
      </div>

      {media.status === "processing" && (
        <div className="absolute inset-x-0 top-0 grid aspect-video place-items-center bg-black/70 text-2xs">
          <span className="flex items-center gap-1.5">
            <Spinner className="size-3.5" />
            Готовлю {Math.round(media.progress * 100)}%
          </span>
        </div>
      )}
      {media.status === "error" && (
        <div
          className="absolute inset-x-0 top-0 grid aspect-video place-items-center bg-danger-soft p-2 text-center text-2xs text-danger"
          title={media.error ?? ""}
        >
          Ошибка: {media.error}
        </div>
      )}

      <div className="absolute end-1 top-1 flex gap-1 opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100">
        {ready && (
          <button
            type="button"
            className="grid size-6 cursor-pointer place-items-center rounded bg-black/70 text-fg hover:text-brand"
            aria-label={`Просмотр «${media.name}»`}
            title="Просмотр"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onOpen}
          >
            <Eye className="size-3.5" />
          </button>
        )}
        {ready && (
          <button
            type="button"
            className="grid size-6 cursor-pointer place-items-center rounded bg-brand text-on-brand"
            aria-label={`Добавить «${media.name}» на таймлайн`}
            title="Добавить на таймлайн"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => editorActions.addMedia(media)}
          >
            <Plus className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          className="grid size-6 cursor-pointer place-items-center rounded bg-black/70 text-fg hover:text-danger"
          aria-label={`Удалить «${media.name}»`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => void onDelete()}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function MediaPreview({ media }: { media: Media }) {
  if (media.kind === "image" && media.status === "ready") {
    return (
      <img
        src={mediaAssetUrl(media.id, "proxy")}
        alt=""
        className="size-full object-contain"
        draggable={false}
      />
    );
  }
  if (media.kind === "video" && media.thumbs) {
    const { thumbs } = media;
    return (
      <div
        className="h-full max-w-full bg-no-repeat"
        style={{
          aspectRatio: `${thumbs.width} / ${thumbs.height}`,
          backgroundImage: `url(${mediaAssetUrl(media.id, "thumbs")})`,
          backgroundSize: `${thumbs.count * 100}% 100%`,
        }}
        aria-hidden
      />
    );
  }
  return <FileAudio className="size-7 text-clip-wave" aria-hidden />;
}
