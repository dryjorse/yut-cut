import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Maximize2,
  Redo2,
  Scissors,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { projectDuration } from "@/shared/editor/layout";
import type { Track } from "@/shared/editor/project";
import { cn } from "@/shared/lib/cn";
import { formatTime } from "@/shared/lib/time";
import { Button } from "@/shared/ui";
import { clipToSplit } from "../../lib/timeline-ops";
import { editorActions } from "../../model/actions";
import {
  getEditor,
  useEditorStore,
  ZOOM_MAX,
  ZOOM_MIN,
} from "../../model/editor-store";
import { registerLaneOrigin } from "../../model/timeline-drag";
import {
  beginPan,
  createSmoothScroll,
  HEADER_WIDTH,
  registerScroller,
} from "../../model/timeline-scroll";
import { TimelineRuler } from "./TimelineRuler";
import { TrackRow } from "./TrackRow";

/** Хвост пустого места после последнего клипа, секунды. */
const TAIL = 30;

function trackLabels(tracks: Track[]): Map<string, string> {
  const labels = new Map<string, string>();
  const overlays = tracks.filter((t) => t.kind === "overlay");
  const audios = tracks.filter((t) => t.kind === "audio");
  // Наложения нумеруем снизу вверх: «Слой 1» — ближний к основной.
  overlays.forEach((t, i) => labels.set(t.id, `Слой ${overlays.length - i}`));
  audios.forEach((t, i) => labels.set(t.id, `Звук ${i + 1}`));
  tracks
    .filter((t) => t.kind === "main")
    .forEach((t) => labels.set(t.id, "Основная"));
  return labels;
}

export function Timeline() {
  const project = useEditorStore((s) => s.project);
  const zoom = useEditorStore((s) => s.zoom);
  const drag = useEditorStore((s) => s.drag);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const hasSelection = useEditorStore((s) => s.selectedClipId !== null);
  // Есть ли под курсором клип, который можно резать (выделенный или на основной).
  const canCut = useEditorStore(
    (s) =>
      s.project !== null &&
      clipToSplit(s.project, s.selectedClipId, s.playhead) !== undefined,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Где на экране нулевая секунда — для перетаскивания и обрезки.
  useEffect(
    () =>
      registerLaneOrigin(() => {
        const rect = contentRef.current?.getBoundingClientRect();
        return (rect?.left ?? 0) + HEADER_WIDTH;
      }),
    [],
  );

  /*
   * Колесо (нужен non-passive слушатель):
   * - просто колесо — по времени, плавно; тачпад вбок — как есть;
   * - Shift+колесо — по дорожкам вверх/вниз;
   * - Ctrl/Alt+колесо — масштаб вокруг курсора мыши.
   * Средняя кнопка — «рука» в любом месте таймлайна.
   */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const unregister = registerScroller(el);
    const smooth = createSmoothScroll(el);

    const onWheel = (event: WheelEvent) => {
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1;
      const dy = event.deltaY * unit;
      const dx = event.deltaX * unit;

      if (event.ctrlKey || event.metaKey || event.altKey) {
        event.preventDefault();
        smooth.cancel();
        const s = getEditor();
        const rect = el.getBoundingClientRect();
        const offset = event.clientX - rect.left;
        const time = (el.scrollLeft + offset - HEADER_WIDTH) / s.zoom;
        s.setZoom(s.zoom * Math.exp(-(dy || dx) * 0.002));
        requestAnimationFrame(() => {
          el.scrollLeft = time * getEditor().zoom + HEADER_WIDTH - offset;
        });
        return;
      }
      if (event.shiftKey) {
        event.preventDefault();
        el.scrollTop += dy || dx;
        return;
      }
      // Тачпад листает вбок сам — не мешаем.
      if (Math.abs(dx) > Math.abs(dy)) return;
      event.preventDefault();
      // Щелчок колеса мыши — ~100 px: едем плавно; тачпад — мелко и сразу.
      smooth.by(dy * 1.5, Math.abs(dy) >= 50);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 1) return;
      smooth.cancel();
      beginPan(event);
    };
    // Без этого средняя кнопка в Windows включает автопрокрутку браузера.
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("mousedown", onMouseDown);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("mousedown", onMouseDown);
      smooth.destroy();
      unregister();
    };
  }, []);

  /*
   * Курсор воспроизведения всегда на виду:
   * - при проигрывании — перелистываем страницу, когда он подходит к краю;
   * - на паузе (стрелки, Home/End, «удалить слева») — показываем, если ушёл.
   * Если пользователь сам укатил таймлайн, а курсор стоит — не дёргаем.
   */
  useEffect(
    () =>
      useEditorStore.subscribe((state, prev) => {
        const el = scrollRef.current;
        if (!el || state.drag) return;
        if (!state.playing && state.playhead === prev.playhead) return;
        const x = HEADER_WIDTH + state.playhead * state.zoom;
        const left = el.scrollLeft + HEADER_WIDTH;
        const right = el.scrollLeft + el.clientWidth;
        if (state.playing) {
          if (x > right - 40 || x < left) el.scrollLeft = x - HEADER_WIDTH - 40;
        } else if (x < left || x > right) {
          el.scrollLeft =
            x - HEADER_WIDTH - (el.clientWidth - HEADER_WIDTH) / 3;
        }
      }),
    [],
  );

  if (!project) return null;
  const duration = projectDuration(project);
  const seconds = duration + TAIL;
  const labels = trackLabels(project.tracks);

  const fit = () => {
    const width = (scrollRef.current?.clientWidth ?? 800) - HEADER_WIDTH - 40;
    getEditor().setZoom(width / Math.max(5, duration));
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  };

  const target = drag?.target;
  const newZone = (edge: "top" | "bottom") => (
    <div
      data-drop-row
      data-new-edge={edge}
      className={cn(
        "flex h-6 items-center border-b border-dashed border-line/50 transition-colors",
        target?.kind === "new" && target.edge === edge && "bg-brand-soft",
      )}
    >
      <div className="sticky start-0 w-36 shrink-0 bg-surface px-2 text-2xs text-fg-muted">
        {drag
          ? edge === "top"
            ? "+ новый слой"
            : "+ новая дорожка звука"
          : ""}
      </div>
      {target?.kind === "new" && target.edge === edge && drag && (
        <div className="relative h-full flex-1">
          <div
            className="pointer-events-none absolute inset-y-1 rounded-md border-2 border-dashed border-brand bg-brand-soft"
            style={{ left: target.start * zoom, width: drag.duration * zoom }}
          />
        </div>
      )}
    </div>
  );

  return (
    <section
      aria-label="Таймлайн"
      className="flex min-h-0 flex-1 flex-col border-t border-line bg-surface"
    >
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => editorActions.deleteSide("left")}
          disabled={!canCut}
          aria-label="Удалить слева от курсора (Q)"
          title="Удалить слева от курсора (Q)"
        >
          <ArrowLeftToLine className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={editorActions.split}
          disabled={!canCut}
          title="Разрезать по курсору (Ctrl+B)"
        >
          <Scissors className="size-3.5" aria-hidden />
          Разрезать
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => editorActions.deleteSide("right")}
          disabled={!canCut}
          aria-label="Удалить справа от курсора (W)"
          title="Удалить справа от курсора (W)"
        >
          <ArrowRightToLine className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={editorActions.deleteSelected}
          disabled={!hasSelection}
          title="Удалить (Delete)"
        >
          <Trash2 className="size-3.5" aria-hidden />
          Удалить
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={editorActions.addText}
          title="Добавить текст к курсору"
        >
          <Type className="size-3.5" aria-hidden />
          Текст
        </Button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => getEditor().undo()}
          disabled={!canUndo}
          aria-label="Отменить (Ctrl+Z)"
          title="Отменить (Ctrl+Z)"
        >
          <Undo2 className="size-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => getEditor().redo()}
          disabled={!canRedo}
          aria-label="Повторить (Ctrl+Shift+Z)"
          title="Повторить (Ctrl+Shift+Z)"
        >
          <Redo2 className="size-4" aria-hidden />
        </Button>

        <PlayheadTime duration={duration} />

        <div className="ms-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Отдалить"
            onClick={() => getEditor().setZoom(zoom / 1.5)}
          >
            <ZoomOut className="size-4" aria-hidden />
          </Button>
          <input
            type="range"
            aria-label="Масштаб таймлайна"
            min={Math.log(ZOOM_MIN)}
            max={Math.log(ZOOM_MAX)}
            step={0.01}
            value={Math.log(zoom)}
            onChange={(e) =>
              getEditor().setZoom(Math.exp(Number(e.target.value)))
            }
            className="w-28 cursor-pointer accent-brand"
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Приблизить"
            onClick={() => getEditor().setZoom(zoom * 1.5)}
          >
            <ZoomIn className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Весь проект"
            title="Весь проект"
            onClick={fit}
          >
            <Maximize2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 scrollbar-timeline overflow-auto overscroll-contain data-panning:cursor-grabbing data-panning:select-none data-panning:*:pointer-events-none"
      >
        <div
          ref={contentRef}
          className="relative min-w-full"
          style={{ width: HEADER_WIDTH + seconds * zoom }}
        >
          <div className="sticky top-0 z-30 flex">
            <div className="sticky start-0 z-10 w-36 shrink-0 border-e border-b border-line bg-surface" />
            <TimelineRuler zoom={zoom} seconds={seconds} />
          </div>

          {newZone("top")}
          {project.tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              label={labels.get(track.id) ?? ""}
              project={project}
              zoom={zoom}
            />
          ))}
          {newZone("bottom")}

          {drag?.snapLine != null && target?.kind !== "main" && (
            <div
              className="pointer-events-none absolute inset-y-0 z-40 w-px bg-snap"
              style={{ left: HEADER_WIDTH + drag.snapLine * zoom }}
            />
          )}
          <Playhead zoom={zoom} />
        </div>
      </div>
    </section>
  );
}

function Playhead({ zoom }: { zoom: number }) {
  const playhead = useEditorStore((s) => s.playhead);
  return (
    <div
      className="pointer-events-none absolute inset-y-0 z-40 w-0.5 -translate-x-1/2 bg-brand"
      style={{ left: HEADER_WIDTH + playhead * zoom }}
    >
      <div className="absolute -top-0.5 left-1/2 size-3 -translate-x-1/2 rotate-45 rounded-sm bg-brand" />
    </div>
  );
}

function PlayheadTime({ duration }: { duration: number }) {
  const playhead = useEditorStore((s) => s.playhead);
  return (
    <span className="ms-2 font-mono text-2xs text-fg-muted">
      <span className="text-fg">{formatTime(playhead)}</span> /{" "}
      {formatTime(duration)}
    </span>
  );
}
