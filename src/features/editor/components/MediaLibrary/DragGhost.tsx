import { useEditorStore } from "../../model/editor-store";

/** Ярлык файла у курсора, пока его тащат из медиатеки и цели ещё нет. */
export function DragGhost() {
  const drag = useEditorStore((s) => s.drag);
  if (!drag || drag.source.type !== "media" || drag.target) return null;
  return (
    <div
      className="pointer-events-none fixed z-50 max-w-48 -translate-x-1/2 -translate-y-full truncate rounded-field border border-brand bg-surface px-2 py-1 text-2xs shadow-lg"
      style={{ left: drag.clientX, top: drag.clientY - 8 }}
    >
      {drag.label}
    </div>
  );
}
