import { CircleCheck, Download, Film, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  EXPORT_FPS,
  EXPORT_RESOLUTIONS,
  exportFileUrl,
  isApiError,
  type ExportFps,
  type ExportResolution,
} from "@/shared/api";
import { projectDuration } from "@/shared/editor/layout";
import { frameSize } from "@/shared/editor/project";
import { cn } from "@/shared/lib/cn";
import { formatTime } from "@/shared/lib/time";
import { Alert, Button, buttonVariants, Segmented } from "@/shared/ui";
import {
  saveProject,
  useExportJob,
  useStartExport,
} from "../../api/editor-api";
import { renderTextPng } from "../../engine/text-render";
import { getEditor, useEditorStore } from "../../model/editor-store";

/** Кнопка «Экспорт» и окно на нативном <dialog> (фокус, Esc, затемнение — браузер). */
export function ExportButton() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const empty = useEditorStore(
    (s) => !s.project || s.project.clips.length === 0,
  );

  return (
    <>
      <Button
        disabled={empty}
        onClick={() => {
          getEditor().setPlaying(false);
          setOpen(true);
          dialogRef.current?.showModal();
        }}
      >
        <Film className="size-4" aria-hidden />
        Экспорт
      </Button>
      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        className="m-auto w-full max-w-md rounded-panel border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70"
      >
        {open && <ExportPanel onClose={() => dialogRef.current?.close()} />}
      </dialog>
    </>
  );
}

function ExportPanel({ onClose }: { onClose: () => void }) {
  const project = useEditorStore((s) => s.project);
  const [resolution, setResolution] = useState<ExportResolution>(1080);
  const [fps, setFps] = useState<ExportFps>(60);
  const [jobId, setJobId] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const start = useStartExport();
  const job = useExportJob(jobId);

  if (!project) return null;
  const duration = projectDuration(project);
  const data = job.data;
  const running = preparing || start.isPending || data?.status === "running";

  const run = async () => {
    setPrepareError(null);
    setPreparing(true);
    try {
      const current = getEditor().project ?? project;
      // Экспорт читает проект с сервера — сохраняем последнюю правку сразу.
      await saveProject(current);
      const { width, height } = frameSize(current.aspect, resolution);
      const texts: Record<string, string> = {};
      for (const clip of current.clips) {
        if (clip.type === "text")
          texts[clip.id] = await renderTextPng(clip, width, height);
      }
      const created = await start.mutateAsync({
        projectId: current.id,
        resolution,
        fps,
        texts,
      });
      setJobId(created.id);
    } catch (error) {
      setPrepareError(
        isApiError(error) ? error.message : "Не удалось начать экспорт",
      );
    } finally {
      setPreparing(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Экспорт видео</h2>
          <p className="text-2xs text-fg-muted">
            MP4 · H.264 + AAC · {fps} к/с · {formatTime(duration)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Закрыть"
          onClick={onClose}
        >
          <X className="size-4" aria-hidden />
        </Button>
      </header>

      <Segmented
        name="export-resolution"
        label="Качество"
        value={String(resolution)}
        options={EXPORT_RESOLUTIONS.map((r) => {
          const size = frameSize(project.aspect, r);
          return {
            value: String(r),
            label: `${r}p · ${size.width}×${size.height}`,
            disabled: running,
          };
        })}
        onChange={(v) =>
          setResolution(EXPORT_RESOLUTIONS.find((r) => String(r) === v) ?? 1080)
        }
      />

      <Segmented
        name="export-fps"
        label="Частота кадров"
        value={String(fps)}
        options={EXPORT_FPS.map((value) => ({
          value: String(value),
          label: `${value} к/с`,
          disabled: running,
        }))}
        onChange={(v) => setFps(EXPORT_FPS.find((f) => String(f) === v) ?? 60)}
      />

      {(prepareError || data?.status === "error") && (
        <Alert>{prepareError ?? data?.error ?? "Ошибка экспорта"}</Alert>
      )}

      {data?.status === "done" ? (
        <div className="flex animate-fade-in flex-col gap-3">
          <p className="flex items-center gap-2 text-control">
            <CircleCheck className="size-4 text-ok" aria-hidden />
            Готово ·{" "}
            {data.size
              ? `${(data.size / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`
              : ""}
          </p>
          <video
            src={exportFileUrl(data.id)}
            controls
            className="aspect-video w-full rounded-field bg-black"
          />
          <a
            href={exportFileUrl(data.id, true)}
            download={data.filename}
            className={cn(buttonVariants({ size: "lg", block: true }))}
          >
            <Download className="size-4" aria-hidden />
            Скачать {data.filename}
          </a>
        </div>
      ) : (
        <>
          {running && (
            <div className="flex flex-col gap-1.5" role="status">
              <div className="h-2 overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="h-full rounded-full bg-brand transition-all"
                  style={{
                    width: `${Math.round((data?.progress ?? 0) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-2xs text-fg-muted">
                {preparing
                  ? "Готовлю текст и сохраняю проект…"
                  : `Собираю видео… ${Math.round((data?.progress ?? 0) * 100)}%`}
              </p>
            </div>
          )}
          <Button size="lg" block loading={running} onClick={() => void run()}>
            {running ? "Экспортирую" : "Экспортировать"}
          </Button>
        </>
      )}
    </div>
  );
}
