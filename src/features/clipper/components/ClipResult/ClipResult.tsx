import {
  ArrowUpRight,
  Check,
  CircleCheck,
  Clapperboard,
  Download,
} from "lucide-react";
import type { Ref } from "react";
import { Link } from "react-router";
import { clipFileUrl, isApiError, type Clip } from "@/shared/api";
import { cn } from "@/shared/lib/cn";
import { formatDuration, formatTime } from "@/shared/lib/time";
import { Alert, Button, buttonVariants, Panel } from "@/shared/ui";
import { useSendToEditor } from "../../api/clipper-api";

export interface ClipResultProps {
  clip: Clip;
  ref?: Ref<HTMLElement>;
}

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} КБ`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;

/** Фрагмент уже в медиатеке редактора: галочка выпрыгивает, плашка вспыхивает зелёным. */
function AddedBadge({ openUrl }: { openUrl: string }) {
  return (
    <div
      role="status"
      className="relative inline-flex h-10 max-w-full animate-fade-in items-center gap-2 rounded-md border border-ok/40 bg-ok-soft ps-3 pe-1 text-control text-fg"
    >
      <span
        className="pointer-events-none absolute inset-0 animate-flash rounded-md"
        aria-hidden
      />
      <Check className="size-4 shrink-0 animate-pop text-ok" aria-hidden />
      <span className="min-w-0 truncate">Добавлено в медиатеку редактора</span>
      <Link
        to={openUrl}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-2xs font-semibold text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg"
      >
        Открыть
        <ArrowUpRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

export function ClipResult({ clip, ref }: ClipResultProps) {
  const src = clipFileUrl(clip.id);
  const send = useSendToEditor();
  // Отметка относится только к тому фрагменту, который отправляли.
  const added = send.variables === clip.id ? send.data : undefined;

  return (
    <Panel
      ref={ref}
      aria-label="Готовый фрагмент"
      className="flex animate-fade-in scroll-mt-6 flex-col gap-4 p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <CircleCheck className="size-5 shrink-0 text-ok" aria-hidden />
          <div className="min-w-0">
            <h2
              className="truncate text-sm font-semibold"
              title={clip.filename}
            >
              {clip.filename}
            </h2>
            <p className="font-mono text-2xs text-fg-muted">
              {formatTime(clip.start)} → {formatTime(clip.end)} ·{" "}
              {formatDuration(clip.end - clip.start)} · {formatSize(clip.size)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {clip.format === "mp4" &&
            (added ? (
              <AddedBadge openUrl={added.openUrl} />
            ) : (
              <Button
                variant="secondary"
                loading={send.isPending}
                onClick={() => send.mutate(clip.id)}
              >
                <Clapperboard className="size-4" aria-hidden />В редактор
              </Button>
            ))}
          <a
            href={clipFileUrl(clip.id, true)}
            download={clip.filename}
            className={cn(buttonVariants({ size: "md" }))}
          >
            <Download className="size-4" aria-hidden />
            Скачать {clip.format.toUpperCase()}
          </a>
        </div>
      </header>

      {send.isError && send.variables === clip.id && (
        <Alert>
          {isApiError(send.error)
            ? send.error.message
            : "Не удалось отправить фрагмент в редактор"}
        </Alert>
      )}

      {clip.format === "mp4" ? (
        <video
          key={clip.id}
          src={src}
          controls
          preload="metadata"
          className="aspect-video w-full rounded-field bg-black"
        />
      ) : (
        <audio key={clip.id} src={src} controls className="w-full" />
      )}
    </Panel>
  );
}
