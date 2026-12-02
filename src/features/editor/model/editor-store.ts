import { create } from "zustand";
import type { Media } from "@/shared/api";
import { projectDuration } from "@/shared/editor/layout";
import type { Project } from "@/shared/editor/project";
import type { DropTarget } from "../lib/timeline-ops";
import { normalize } from "../lib/timeline-ops";

const HISTORY_LIMIT = 100;
/** Правки с одним ключом чаще этого интервала склеиваются в одну запись истории. */
const COALESCE_MS = 1200;

export const ZOOM_MIN = 4;
export const ZOOM_MAX = 400;
export const ZOOM_DEFAULT = 60;

/** Перетаскивание клипа или файла из медиатеки над таймлайном. */
export interface DragState {
  source: { type: "clip"; clipId: string } | { type: "media"; mediaId: string };
  /** Курсор, для «призрака» файла вне таймлайна. */
  clientX: number;
  clientY: number;
  /** Длительность перетаскиваемого, секунды. */
  duration: number;
  label: string;
  target: DropTarget | null;
  /** Время линии прилипания или null. */
  snapLine: number | null;
}

export type SaveState = "saved" | "saving" | "error";

interface EditorState {
  project: Project | null;
  past: Project[];
  future: Project[];
  lastKey: string | null;
  lastAt: number;

  media: Record<string, Media>;
  selectedClipId: string | null;
  playhead: number;
  playing: boolean;
  zoom: number;
  drag: DragState | null;
  saveState: SaveState;

  load: (project: Project) => void;
  /** Изменить проект с записью в историю; key склеивает частые правки (ползунки, перетаскивание). */
  commit: (update: (project: Project) => Project, key?: string) => void;
  undo: () => void;
  redo: () => void;
  setMedia: (list: Media[]) => void;
  select: (clipId: string | null) => void;
  setPlayhead: (t: number) => void;
  setPlaying: (playing: boolean) => void;
  setZoom: (zoom: number) => void;
  setDrag: (drag: DragState | null) => void;
  setSaveState: (state: SaveState) => void;
}

const clampZoom = (zoom: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

export const useEditorStore = create<EditorState>()((set, get) => ({
  project: null,
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  media: {},
  selectedClipId: null,
  playhead: 0,
  playing: false,
  zoom: ZOOM_DEFAULT,
  drag: null,
  saveState: "saved",

  load: (project) =>
    set({
      project: normalize(project),
      past: [],
      future: [],
      lastKey: null,
      selectedClipId: null,
      playhead: 0,
      playing: false,
      drag: null,
      saveState: "saved",
    }),

  commit: (update, key) => {
    const { project, past, lastKey, lastAt, selectedClipId } = get();
    if (!project) return;
    const next = update(project);
    if (next === project) return;
    const now = Date.now();
    const coalesce =
      key !== undefined && key === lastKey && now - lastAt < COALESCE_MS;
    set({
      project: next,
      past: coalesce ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      lastKey: key ?? null,
      lastAt: now,
      selectedClipId:
        selectedClipId && next.clips.some((c) => c.id === selectedClipId)
          ? selectedClipId
          : null,
    });
  },

  undo: () => {
    const { project, past, future } = get();
    const previous = past.at(-1);
    if (!project || !previous) return;
    set({
      project: previous,
      past: past.slice(0, -1),
      future: [project, ...future],
      lastKey: null,
    });
  },

  redo: () => {
    const { project, past, future } = get();
    const [next, ...rest] = future;
    if (!project || !next) return;
    set({
      project: next,
      past: [...past, project],
      future: rest,
      lastKey: null,
    });
  },

  setMedia: (list) =>
    set({ media: Object.fromEntries(list.map((m) => [m.id, m])) }),
  select: (selectedClipId) => set({ selectedClipId }),
  setPlayhead: (t) => {
    const project = get().project;
    const max = project ? Math.max(projectDuration(project), 0) : 0;
    set({ playhead: Math.min(Math.max(0, t), max) });
  },
  setPlaying: (playing) => set({ playing }),
  setZoom: (zoom) => set({ zoom: clampZoom(zoom) }),
  setDrag: (drag) => set({ drag }),
  setSaveState: (saveState) => set({ saveState }),
}));

/** Выделенный клип. */
export const selectSelectedClip = (state: EditorState) =>
  state.project?.clips.find((c) => c.id === state.selectedClipId) ?? null;

export const getEditor = () => useEditorStore.getState();
