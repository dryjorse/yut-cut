import "../../lib/fonts";
import {
  ArrowLeft,
  CloudAlert,
  CloudCheck,
  LoaderCircle,
  Upload,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { isApiError } from "@/shared/api";
import { Alert, buttonVariants, Spinner } from "@/shared/ui";
import { useMediaList, useProject } from "../../api/editor-api";
import { getEditor, useEditorStore } from "../../model/editor-store";
import { useAutosave } from "../../model/use-autosave";
import {
  INSPECTOR_LIMITS,
  LIBRARY_LIMITS,
  TIMELINE_LIMITS,
  usePanelLayout,
} from "../../model/panel-layout";
import { useHotkeys } from "../../model/use-hotkeys";
import {
  useMediaUploader,
  useWindowFileDrop,
} from "../../model/use-media-uploader";
import { ExportButton } from "../ExportDialog/ExportDialog";
import { Inspector } from "../Inspector/Inspector";
import { DragGhost } from "../MediaLibrary/DragGhost";
import { MediaLibrary } from "../MediaLibrary/MediaLibrary";
import { Preview } from "../Preview/Preview";
import { Timeline } from "../Timeline";
import { Splitter } from "./Splitter";

export interface EditorScreenProps {
  projectId: string;
}

export function EditorScreen({ projectId }: EditorScreenProps) {
  const query = useProject(projectId);
  const loaded = useEditorStore((s) => s.project?.id === projectId);

  useEffect(() => {
    if (query.data) getEditor().load(query.data);
  }, [query.data]);

  // Уход со страницы — останавливаем воспроизведение.
  useEffect(() => () => getEditor().setPlaying(false), []);

  if (query.isError) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-10 text-center">
        <Alert>
          {isApiError(query.error) && query.error.code === "project_not_found"
            ? "Проект не найден — возможно, его удалили."
            : "Не удалось открыть проект."}
        </Alert>
        <Link to="/editor" className={buttonVariants({ variant: "secondary" })}>
          К проектам
        </Link>
      </div>
    );
  }
  if (!loaded)
    return <Spinner className="m-auto mt-20 size-6" label="Открываю проект" />;
  return <Workspace />;
}

function Workspace() {
  const media = useMediaList();
  const uploader = useMediaUploader();
  const fileDrag = useWindowFileDrop(uploader.upload);
  useAutosave();
  useHotkeys();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const layout = usePanelLayout.getState();
  const libraryWidth = usePanelLayout((s) => s.libraryWidth);
  const inspectorWidth = usePanelLayout((s) => s.inspectorWidth);
  const timelineHeight = usePanelLayout((s) => s.timelineHeight);

  useEffect(() => {
    if (media.data) getEditor().setMedia(media.data);
  }, [media.data]);

  return (
    <>
      <div className="grid h-full place-items-center p-8 text-center text-control text-fg-muted lg:hidden">
        Редактор рассчитан на экран шире 1024 px — откройте его на компьютере.
      </div>
      <div
        ref={workspaceRef}
        className="relative hidden h-full min-h-0 flex-col max-lg:hidden lg:flex"
      >
        <EditorBar />
        <div ref={rowRef} className="flex min-h-0 flex-1">
          <div
            className="flex min-h-0 shrink-0 flex-col"
            style={{ inlineSize: libraryWidth, maxInlineSize: "35%" }}
          >
            <MediaLibrary uploader={uploader} />
          </div>
          <Splitter
            label="Ширина медиатеки"
            orientation="vertical"
            direction={1}
            value={libraryWidth}
            limits={LIBRARY_LIMITS}
            containerRef={rowRef}
            onChange={layout.setLibraryWidth}
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Preview />
          </div>
          <Splitter
            label="Ширина панели свойств"
            orientation="vertical"
            direction={-1}
            value={inspectorWidth}
            limits={INSPECTOR_LIMITS}
            containerRef={rowRef}
            onChange={layout.setInspectorWidth}
          />
          <div
            className="flex min-h-0 shrink-0 flex-col"
            style={{ inlineSize: inspectorWidth, maxInlineSize: "35%" }}
          >
            <Inspector />
          </div>
        </div>
        <Splitter
          label="Высота таймлайна"
          orientation="horizontal"
          direction={-1}
          value={timelineHeight}
          limits={TIMELINE_LIMITS}
          containerRef={workspaceRef}
          onChange={layout.setTimelineHeight}
        />
        <div
          className="flex min-h-0 shrink-0 flex-col"
          style={{ blockSize: timelineHeight, maxBlockSize: "70%" }}
        >
          <Timeline />
        </div>
        {fileDrag && (
          <div className="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-panel border-2 border-dashed border-brand bg-black/70">
            <span className="flex items-center gap-2 text-base font-semibold">
              <Upload className="size-5 text-brand" aria-hidden />
              Отпустите, чтобы добавить в медиатеку
            </span>
          </div>
        )}
        <DragGhost />
      </div>
    </>
  );
}

function EditorBar() {
  const name = useEditorStore((s) => s.project?.name ?? "");
  const saveState = useEditorStore((s) => s.saveState);
  return (
    <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
      <Link
        to="/editor"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Проекты
      </Link>
      <h1 className="min-w-0 truncate text-sm font-semibold">{name}</h1>
      <span
        className="flex items-center gap-1.5 text-2xs text-fg-muted"
        role="status"
      >
        {saveState === "saving" && (
          <>
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />{" "}
            Сохраняю…
          </>
        )}
        {saveState === "saved" && (
          <>
            <CloudCheck className="size-3.5 text-ok" aria-hidden /> Сохранено
          </>
        )}
        {saveState === "error" && (
          <>
            <CloudAlert className="size-3.5 text-danger" aria-hidden /> Не
            сохранено — повторю
          </>
        )}
      </span>
      <div className="ms-auto">
        <ExportButton />
      </div>
    </div>
  );
}
