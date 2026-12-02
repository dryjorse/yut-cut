import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface PanelLimits {
  default: number;
  min: number;
  maxShare: number;
}

export const LIBRARY_LIMITS: PanelLimits = {
  default: 300,
  min: 200,
  maxShare: 0.35,
};

export const INSPECTOR_LIMITS: PanelLimits = {
  default: 320,
  min: 240,
  maxShare: 0.35,
};

export const TIMELINE_LIMITS: PanelLimits = {
  default: 280,
  min: 150,
  maxShare: 0.7,
};

export function clampPanel(
  value: number,
  limits: PanelLimits,
  containerSize: number,
): number {
  const max = Math.max(limits.min, containerSize * limits.maxShare);
  return Math.round(Math.min(max, Math.max(limits.min, value)));
}

interface PanelLayoutState {
  libraryWidth: number;
  inspectorWidth: number;
  timelineHeight: number;
  setLibraryWidth: (value: number) => void;
  setInspectorWidth: (value: number) => void;
  setTimelineHeight: (value: number) => void;
}

export const usePanelLayout = create<PanelLayoutState>()(
  persist(
    (set) => ({
      libraryWidth: LIBRARY_LIMITS.default,
      inspectorWidth: INSPECTOR_LIMITS.default,
      timelineHeight: TIMELINE_LIMITS.default,
      setLibraryWidth: (libraryWidth) => set({ libraryWidth }),
      setInspectorWidth: (inspectorWidth) => set({ inspectorWidth }),
      setTimelineHeight: (timelineHeight) => set({ timelineHeight }),
    }),
    {
      name: "yt-cutter:editor-layout",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ libraryWidth, inspectorWidth, timelineHeight }) => ({
        libraryWidth,
        inspectorWidth,
        timelineHeight,
      }),
    },
  ),
);
