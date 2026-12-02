import { describe, expect, it } from "vitest";
import { createExportSchema } from "./export-contract";

const base = { projectId: "p", resolution: 1440, texts: {} };

describe("createExportSchema", () => {
  it("без частоты кадров берёт 30", () => {
    expect(createExportSchema.parse(base).fps).toBe(30);
  });

  it("принимает 60 к/с и 1440p", () => {
    const parsed = createExportSchema.parse({ ...base, fps: 60 });
    expect([parsed.fps, parsed.resolution]).toEqual([60, 1440]);
  });

  it("отклоняет неподдерживаемые значения", () => {
    expect(createExportSchema.safeParse({ ...base, fps: 45 }).success).toBe(
      false,
    );
    expect(
      createExportSchema.safeParse({ ...base, resolution: 2160 }).success,
    ).toBe(false);
  });
});
