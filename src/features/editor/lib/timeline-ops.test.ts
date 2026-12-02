import { describe, expect, it } from "vitest";
import { layoutMain, projectDuration } from "@/shared/editor/layout";
import type { Clip, Project } from "@/shared/editor/project";
import { snapSpan } from "./snapping";
import { media, testProject, text } from "./test-project";
import {
  applyDrop,
  deleteClip,
  deleteSide,
  mainInsertIndex,
  maxClipDuration,
  normalize,
  setClipDuration,
  splitClip,
  trimClip,
} from "./timeline-ops";

const starts = (p: Project, trackId = "main") =>
  p.clips
    .filter((c) => c.trackId === trackId)
    .sort((a, b) => a.start - b.start)
    .map((c) => `${c.id}@${+c.start.toFixed(3)}`);
const byId = (p: Project, id: string) =>
  p.clips.find((c) => c.id === id) as Clip;

describe("магнитная основная дорожка", () => {
  it("ставит клипы встык, переход наслаивает соседей", () => {
    const p = layoutMain(
      testProject([
        media("a", "main", 0, 5),
        media("b", "main", 9, 3, {
          transition: { type: "fade", duration: 0.5 },
        }),
        media("c", "main", 20, 4),
      ]),
    );
    expect(starts(p)).toEqual(["a@0", "b@4.5", "c@7.5"]);
    expect(projectDuration(p)).toBeCloseTo(11.5);
  });

  it("переход у первого клипа снимается, слишком длинный — укорачивается", () => {
    const p = layoutMain(
      testProject([
        media("a", "main", 0, 2, { transition: { type: "fade", duration: 1 } }),
        media("b", "main", 2, 4, { transition: { type: "fade", duration: 3 } }),
      ]),
    );
    expect((byId(p, "a") as { transition: unknown }).transition).toBeNull();
    expect(
      (byId(p, "b") as { transition: { duration: number } }).transition
        .duration,
    ).toBe(1);
  });

  it("удаление закрывает дыру", () => {
    const p = normalize(
      testProject([
        media("a", "main", 0, 5),
        media("b", "main", 5, 3),
        media("c", "main", 8, 4),
      ]),
    );
    expect(starts(deleteClip(p, "b"))).toEqual(["a@0", "c@5"]);
  });

  it("вставка по индексу сдвигает остальные", () => {
    const p = normalize(
      testProject([media("a", "main", 0, 5), media("b", "main", 5, 3)]),
    );
    const index = mainInsertIndex(p, 4.9, null); // правее середины a
    expect(index).toBe(1);
    const next = applyDrop(p, media("x", "main", 0, 2), {
      kind: "main",
      index,
    });
    expect(starts(next)).toEqual(["a@0", "x@5", "b@7"]);
  });

  it("перенос клипа в начало", () => {
    const p = normalize(
      testProject([media("a", "main", 0, 5), media("b", "main", 5, 3)]),
    );
    const b = byId(p, "b");
    expect(starts(applyDrop(p, b, { kind: "main", index: 0 }))).toEqual([
      "b@0",
      "a@3",
    ]);
  });
});

describe("свободные дорожки", () => {
  it("клип поверх другого уходит на новый слой над ним", () => {
    const p = normalize(
      testProject([media("a", "main", 0, 10), media("o1", "ov", 2, 4)]),
    );
    const next = applyDrop(p, media("o2", "ov", 0, 3), {
      kind: "track",
      trackId: "ov",
      start: 3,
    });
    const o2 = byId(next, "o2");
    expect(o2.trackId).not.toBe("ov");
    const order = next.tracks.map((t) => t.id);
    expect(order.indexOf(o2.trackId)).toBe(order.indexOf("ov") - 1);
  });

  it("клип в свободное место остаётся на дорожке", () => {
    const p = normalize(
      testProject([media("a", "main", 0, 10), media("o1", "ov", 0, 2)]),
    );
    const next = applyDrop(p, media("o2", "ov", 0, 3), {
      kind: "track",
      trackId: "ov",
      start: 2,
    });
    expect(byId(next, "o2").trackId).toBe("ov");
  });

  it("пустые дорожки убираются, основная остаётся", () => {
    const p = normalize(testProject([media("a", "main", 0, 10)]));
    expect(p.tracks.map((t) => t.kind)).toEqual(["main"]);
  });

  it("новый слой сверху для текста", () => {
    const p = normalize(
      testProject([media("a", "main", 0, 10), text("t1", "ov", 0, 3)]),
    );
    const next = applyDrop(p, text("t2", "", 0, 2), {
      kind: "new",
      edge: "top",
      start: 1,
    });
    expect(next.tracks[0]?.id).toBe(byId(next, "t2").trackId);
  });
});

describe("обрезка", () => {
  const p = normalize(
    testProject([
      media("a", "main", 0, 5, { in: 2 }),
      media("b", "main", 5, 3),
      media("m", "au", 1, 4, { in: 1 }),
    ]),
  );

  it("конец основной дорожки — сдвигает следующие (ripple)", () => {
    const next = trimClip(p, "a", "end", 3, { duration: 60 });
    expect(starts(next)).toEqual(["a@0", "b@3"]);
  });

  it("начало основной дорожки — сдвигает точку входа, клип остаётся в начале", () => {
    const next = trimClip(p, "a", "start", 1.5, { duration: 60 });
    const a = byId(next, "a") as {
      in: number;
      duration: number;
      start: number;
    };
    expect([a.start, a.in, a.duration]).toEqual([0, 3.5, 3.5]);
    expect(starts(next)).toEqual(["a@0", "b@3.5"]);
  });

  it("нельзя вытянуть больше исходника", () => {
    const next = trimClip(p, "a", "end", 100, { duration: 10 });
    expect(byId(next, "a").duration).toBe(8); // 10 − in 2
    const back = trimClip(p, "m", "start", -5, { duration: 60 });
    const m = byId(back, "m") as { in: number; start: number };
    expect([m.start, m.in]).toEqual([0, 0]);
  });
});

describe("точная длительность клипа", () => {
  const p = normalize(
    testProject([
      media("a", "main", 0, 5, { in: 2 }),
      media("b", "main", 5, 3),
      media("m", "au", 1, 4),
      media("n", "au", 7, 2),
    ]),
  );
  const source = { duration: 10 };

  it("укорачивает клип с конца и сдвигает следующие", () => {
    const next = setClipDuration(p, "a", 3, source);
    expect(byId(next, "a").duration).toBe(3);
    expect(starts(next)).toEqual(["a@0", "b@3"]);
  });

  it("не больше остатка исходника и не меньше минимума", () => {
    expect(byId(setClipDuration(p, "a", 100, source), "a").duration).toBe(8);
    expect(byId(setClipDuration(p, "a", 0, source), "a").duration).toBe(0.1);
  });

  it("на свободной дорожке не заходит на соседний клип", () => {
    expect(byId(setClipDuration(p, "m", 100, source), "m").duration).toBe(6);
  });

  it("считает максимум по исходнику с учётом точки входа", () => {
    expect(maxClipDuration(byId(p, "a"), source)).toBe(8);
    expect(maxClipDuration(byId(p, "a"), undefined)).toBe(Infinity);
  });
});

describe("разрез", () => {
  it("делит клип: правая часть продолжает исходник", () => {
    const p = normalize(
      testProject([
        media("a", "main", 0, 6, { in: 1, fadeIn: 1, audioFadeOut: 2 }),
      ]),
    );
    const next = splitClip(p, "a", 2);
    const parts = next.clips.sort((x, y) => x.start - y.start) as {
      in: number;
      duration: number;
      start: number;
      fadeIn: number;
      audioFadeOut: number;
    }[];
    expect(parts.map((c) => [c.start, c.in, c.duration])).toEqual([
      [0, 1, 2],
      [2, 3, 4],
    ]);
    expect(parts[0]?.audioFadeOut).toBe(0);
    expect(parts[1]?.fadeIn).toBe(0);
  });

  it("у самого края не режет", () => {
    const p = normalize(testProject([media("a", "main", 0, 6)]));
    expect(splitClip(p, "a", 0.05)).toBe(p);
  });
});

describe("удалить слева / справа от курсора", () => {
  const p = normalize(
    testProject([
      media("a", "main", 0, 6, { in: 1, fadeIn: 1 }),
      media("b", "main", 6, 3),
      media("m", "au", 2, 4, { in: 1 }),
    ]),
  );
  const parts = (q: Project, id: string) => {
    const c = byId(q, id) as { start: number; in: number; duration: number };
    return [c.start, c.in, c.duration];
  };

  it("слева на основной: клип остаётся в начале, следующие сдвигаются", () => {
    const next = deleteSide(p, "a", "left", 2, { duration: 60 });
    expect(parts(next, "a")).toEqual([0, 3, 4]);
    expect(starts(next)).toEqual(["a@0", "b@4"]);
    expect((byId(next, "a") as { fadeIn: number }).fadeIn).toBe(1);
  });

  it("справа на основной: хвост убран, следующие подтянулись", () => {
    const next = deleteSide(p, "a", "right", 2, { duration: 60 });
    expect(parts(next, "a")).toEqual([0, 1, 2]);
    expect(starts(next)).toEqual(["a@0", "b@2"]);
  });

  it("на свободной дорожке остаток стоит на месте", () => {
    const left = deleteSide(p, "m", "left", 3, { duration: 60 });
    expect(parts(left, "m")).toEqual([3, 2, 3]);
    const right = deleteSide(p, "m", "right", 3, { duration: 60 });
    expect(parts(right, "m")).toEqual([2, 1, 1]);
  });

  it("курсор вне клипа или у самого края — ничего не меняет", () => {
    expect(deleteSide(p, "a", "left", 7, { duration: 60 })).toBe(p);
    expect(deleteSide(p, "a", "right", 0.05, { duration: 60 })).toBe(p);
  });
});

describe("прилипание", () => {
  it("тянет ближний край", () => {
    expect(snapSpan(4.93, 2, [0, 5, 10], 0.1)).toEqual({ start: 5, line: 5 });
    expect(snapSpan(7.95, 2, [0, 5, 10], 0.1)).toEqual({ start: 8, line: 10 });
    expect(snapSpan(6, 2, [0, 5, 10], 0.1)).toEqual({ start: 6, line: null });
  });
});
