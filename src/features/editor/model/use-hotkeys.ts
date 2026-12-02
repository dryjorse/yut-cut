import { useEffect } from "react";
import { editorActions } from "./actions";
import { getEditor } from "./editor-store";
import { togglePreviewFullscreen } from "./preview-fullscreen";

const TEXT_INPUT =
  "textarea, select, [contenteditable='true'], input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color])";

/**
 * Горячие клавиши. По e.code — работают в любой раскладке.
 * Пробел — play, Ctrl+B / S — разрезать, Q / W — удалить слева / справа
 * от курсора, Delete — удалить,
 * Ctrl+Z / Ctrl+Shift+Z — отмена/повтор, ←/→ — кадр (Shift — секунда),
 * F — превью во весь экран.
 */
export function useHotkeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(TEXT_INPUT)) return;
      // В открытом окне (просмотр, экспорт) клавиши принадлежат окну.
      if (document.querySelector("dialog[open]")) return;
      const onRange =
        target instanceof HTMLInputElement && target.type === "range";
      const mod = event.ctrlKey || event.metaKey;
      const s = getEditor();

      if (mod && event.code === "KeyZ") {
        event.preventDefault();
        if (event.shiftKey) s.redo();
        else s.undo();
      } else if (mod && event.code === "KeyY") {
        event.preventDefault();
        s.redo();
      } else if (
        (mod && event.code === "KeyB") ||
        (!mod && event.code === "KeyS")
      ) {
        event.preventDefault();
        editorActions.split();
      } else if (mod) {
        return;
      } else if (event.code === "Space") {
        event.preventDefault();
        editorActions.togglePlay();
      } else if (event.code === "KeyQ" || event.code === "KeyW") {
        event.preventDefault();
        editorActions.deleteSide(event.code === "KeyQ" ? "left" : "right");
      } else if (event.code === "Delete" || event.code === "Backspace") {
        event.preventDefault();
        editorActions.deleteSelected();
      } else if (
        !onRange &&
        (event.code === "ArrowLeft" || event.code === "ArrowRight")
      ) {
        event.preventDefault();
        const sign = event.code === "ArrowLeft" ? -1 : 1;
        editorActions.step(sign * (event.shiftKey ? 1 : 1 / 30));
      } else if (event.code === "KeyF") {
        event.preventDefault();
        togglePreviewFullscreen();
      } else if (event.code === "Home") {
        s.setPlayhead(0);
      } else if (event.code === "End") {
        s.setPlayhead(Number.MAX_SAFE_INTEGER);
      } else if (event.code === "Escape") {
        s.select(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
