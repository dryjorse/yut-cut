import {
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
} from "lucide-react";
import { projectDuration } from "@/shared/editor/layout";
import { formatTime } from "@/shared/lib/time";
import { Button } from "@/shared/ui";
import { editorActions } from "../../model/actions";
import { getEditor, useEditorStore } from "../../model/editor-store";
import { togglePreviewFullscreen } from "../../model/preview-fullscreen";

export function Transport() {
  const playing = useEditorStore((s) => s.playing);
  const playhead = useEditorStore((s) => s.playhead);
  const duration = useEditorStore((s) =>
    s.project ? projectDuration(s.project) : 0,
  );

  return (
    <div className="flex h-12 shrink-0 items-center justify-center gap-1 border-t border-line bg-surface px-3">
      <span className="me-auto w-28 font-mono text-control">
        {formatTime(playhead)}
        <span className="text-fg-muted"> / {formatTime(duration)}</span>
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="В начало (Home)"
        onClick={() => getEditor().setPlayhead(0)}
      >
        <SkipBack className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Кадр назад (←)"
        onClick={() => editorActions.step(-1 / 30)}
      >
        <StepBack className="size-4" aria-hidden />
      </Button>
      <Button
        size="icon"
        className="size-10 rounded-full"
        aria-label={playing ? "Пауза (Пробел)" : "Играть (Пробел)"}
        disabled={duration === 0}
        onClick={editorActions.togglePlay}
      >
        {playing ? (
          <Pause className="size-4" aria-hidden />
        ) : (
          <Play className="size-4" aria-hidden />
        )}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Кадр вперёд (→)"
        onClick={() => editorActions.step(1 / 30)}
      >
        <StepForward className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="В конец (End)"
        onClick={() => getEditor().setPlayhead(duration)}
      >
        <SkipForward className="size-4" aria-hidden />
      </Button>
      <span className="ms-auto flex w-28 justify-end">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Во весь экран (F)"
          title="Во весь экран (F)"
          onClick={togglePreviewFullscreen}
        >
          <Maximize className="size-4 fullscreen:hidden" aria-hidden />
          <Minimize className="hidden size-4 fullscreen:block" aria-hidden />
        </Button>
      </span>
    </div>
  );
}
