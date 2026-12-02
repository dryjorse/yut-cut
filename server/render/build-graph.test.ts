// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  media,
  testProject,
  text,
} from "../../src/features/editor/lib/test-project.ts";
import { buildRenderPlan, type RenderMedia } from "./build-graph.ts";

const files = new Map<string, RenderMedia>([
  [
    "m-a",
    { path: "a.mp4", kind: "video", width: 1280, height: 720, hasAudio: true },
  ],
  [
    "m-b",
    { path: "b.mp4", kind: "video", width: 720, height: 1280, hasAudio: false },
  ],
  [
    "m-o",
    { path: "o.mp4", kind: "video", width: 1280, height: 720, hasAudio: true },
  ],
  [
    "m-m",
    { path: "m.mp3", kind: "audio", width: null, height: null, hasAudio: true },
  ],
]);

describe("buildRenderPlan", () => {
  const project = testProject([
    media("a", "main", 0, 5, { in: 2 }),
    media("b", "main", 5, 4, { transition: { type: "wipeleft", duration: 1 } }),
    media("o", "ov", 1, 2, {
      transform: { x: 0.75, y: 0.25, scale: 0.5, opacity: 0.8 },
      fadeIn: 0.5,
      volume: 0,
    }),
    media("m", "au", 0, 8, {
      mediaKind: "audio",
      volume: 0.5,
      audioFadeOut: 2,
    }),
    text("t", "ov", 6, 2),
  ]);
  const plan = buildRenderPlan({
    project,
    media: files,
    textImages: new Map([["t", "t.png"]]),
    width: 1920,
    height: 1080,
  });

  it("частота кадров входов и фона берётся из запроса", () => {
    const sixty = buildRenderPlan({
      project,
      media: files,
      textImages: new Map([["t", "t.png"]]),
      width: 1920,
      height: 1080,
      fps: 60,
    });
    expect(sixty.inputArgs.join(" ")).toContain("-framerate 60");
    expect(sixty.filter).toContain("fps=60");
    expect(sixty.filter).toContain("r=60");
    expect(plan.filter).toContain("fps=30");
  });

  it("длительность — конец последнего клипа с учётом перехода", () => {
    expect(plan.duration).toBe(8);
  });

  it("вход клипа — отрезок исходника, текст — зацикленный PNG", () => {
    expect(plan.inputArgs.join(" ")).toContain("-ss 2.000 -t 5.000 -i a.mp4");
    expect(plan.inputArgs.join(" ")).toContain(
      "-loop 1 -framerate 30 -t 2.000 -i t.png",
    );
  });

  it("переход — xfade со смещением на начало второго клипа", () => {
    expect(plan.filter).toContain(
      "xfade=transition=wipeleft:duration=1.000:offset=4.000",
    );
  });

  it("вертикальное видео вписано по центру кадра", () => {
    // 720×1280 в 1920×1080: высота 1080, ширина 608, x = (1920−608)/2
    expect(plan.filter).toMatch(/scale=608:1080/);
    expect(plan.filter).toMatch(/overlay=x=656:y=0/);
  });

  it("наложение: масштаб, прозрачность, фейд, время показа", () => {
    expect(plan.filter).toContain("scale=960:540");
    expect(plan.filter).toContain("colorchannelmixer=aa=0.800");
    expect(plan.filter).toContain("fade=t=in:st=0:d=0.500:alpha=1");
    expect(plan.filter).toContain("enable='between(t,1.000,3.000)'");
  });

  it("звук: фейды на стыке не короче перехода, музыка сдвинута и смешана", () => {
    expect(plan.filter).toMatch(/\[0:a\][^;]*afade=t=out:st=4\.000:d=1\.000/);
    expect(plan.filter).toMatch(
      /volume=0\.500,afade=t=out:st=6\.000:d=2\.000,adelay=0:all=1/,
    );
    expect(plan.filter).toContain("amix=inputs=3:normalize=0");
  });
});
