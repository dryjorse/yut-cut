import type {
  MediaClip,
  Project,
  TextClip,
} from "../../../shared/editor/project";
import {
  DEFAULT_TEXT_STYLE,
  DEFAULT_TRANSFORM,
} from "../../../shared/editor/project";

/** Проект для тестов: основная дорожка + слой наложения + звук. */
export function testProject(clips: (MediaClip | TextClip)[] = []): Project {
  return {
    id: "p",
    name: "Тест",
    aspect: "16:9",
    createdAt: "",
    updatedAt: "",
    tracks: [
      { id: "ov", kind: "overlay", muted: false, hidden: false },
      { id: "main", kind: "main", muted: false, hidden: false },
      { id: "au", kind: "audio", muted: false, hidden: false },
    ],
    clips,
  };
}

export function media(
  id: string,
  trackId: string,
  start: number,
  duration: number,
  extra: Partial<MediaClip> = {},
): MediaClip {
  return {
    id,
    type: "media",
    mediaId: `m-${id}`,
    mediaKind: trackId === "au" ? "audio" : "video",
    trackId,
    start,
    duration,
    in: 0,
    transform: { ...DEFAULT_TRANSFORM },
    fadeIn: 0,
    fadeOut: 0,
    volume: 1,
    audioFadeIn: 0,
    audioFadeOut: 0,
    transition: null,
    ...extra,
  };
}

export function text(
  id: string,
  trackId: string,
  start: number,
  duration: number,
): TextClip {
  return {
    id,
    type: "text",
    trackId,
    start,
    duration,
    transform: { ...DEFAULT_TRANSFORM },
    fadeIn: 0,
    fadeOut: 0,
    text: "Привет",
    style: { ...DEFAULT_TEXT_STYLE },
  };
}
