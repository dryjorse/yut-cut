import type { Media } from "@/shared/api";
import { FPS } from "@/shared/editor/project";
import {
  applyDrop,
  clipToSplit,
  createMediaClip,
  createTextClip,
  deleteClip,
  deleteSide,
  mediaClass,
  quickAddTarget,
  splitClip,
} from "../lib/timeline-ops";
import { getEditor } from "./editor-store";

/** Действия редактора для кнопок и горячих клавиш. */
export const editorActions = {
  togglePlay: () => {
    const s = getEditor();
    s.setPlaying(!s.playing);
  },

  split: () => {
    const s = getEditor();
    if (!s.project) return;
    const clip = clipToSplit(s.project, s.selectedClipId, s.playhead);
    if (clip) s.commit((p) => splitClip(p, clip.id, s.playhead));
  },

  /**
   * Удалить часть клипа слева или справа от курсора. После «слева» курсор
   * встаёт на новое начало клипа (на основной дорожке клип сдвинулся влево).
   */
  deleteSide: (side: "left" | "right") => {
    const s = getEditor();
    if (!s.project) return;
    const clip = clipToSplit(s.project, s.selectedClipId, s.playhead);
    if (!clip) return;
    const source = clip.type === "media" ? s.media[clip.mediaId] : undefined;
    s.commit((p) => deleteSide(p, clip.id, side, s.playhead, source));
    s.select(clip.id);
    if (side === "left") {
      const moved = getEditor().project?.clips.find((c) => c.id === clip.id);
      if (moved) s.setPlayhead(moved.start);
    }
  },

  deleteSelected: () => {
    const s = getEditor();
    const id = s.selectedClipId;
    if (id) s.commit((p) => deleteClip(p, id));
  },

  /** «+» у файла: видео и картинки — в конец основной дорожки, звук — к курсору. */
  addMedia: (media: Media) => {
    const s = getEditor();
    if (!s.project || media.status !== "ready") return;
    const cls = mediaClass(media);
    const clip = createMediaClip(media, cls === "visual" ? "main" : "audio");
    const target = quickAddTarget(s.project, cls, s.playhead, clip.duration);
    s.commit((p) => applyDrop(p, clip, target));
    s.select(clip.id);
  },

  addText: () => {
    const s = getEditor();
    if (!s.project) return;
    const clip = createTextClip();
    const target = quickAddTarget(s.project, "text", s.playhead, clip.duration);
    s.commit((p) => applyDrop(p, clip, target));
    s.select(clip.id);
  },

  step: (seconds: number) => {
    const s = getEditor();
    s.setPlaying(false);
    s.setPlayhead(Math.round((s.playhead + seconds) * FPS) / FPS);
  },
};
