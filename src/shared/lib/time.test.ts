import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatTime,
  formatTimeForFilename,
  parseTime,
} from "./time";

describe("parseTime", () => {
  it.each([
    ["0", 0],
    ["83", 83],
    ["83.5", 83.5],
    ["83,5", 83.5],
    ["1:23", 83],
    ["01:23", 83],
    ["1:23:45", 5025],
    ["0:00:07.25", 7.25],
    ["1h2m3s", 3723],
    ["1h 2m 3s", 3723],
    ["2m", 120],
    ["90s", 90],
    ["1ч 2м 3с", 3723],
    ["  1:00  ", 60],
  ])("%s → %d", (input, expected) => {
    expect(parseTime(input)).toBe(expected);
  });

  it.each([
    "",
    "  ",
    "abc",
    "1:",
    ":30",
    "1:60",
    "1:60:00",
    "1:2:3:4",
    "-5",
    "5x",
  ])("отклоняет «%s»", (input) => {
    expect(parseTime(input)).toBeNull();
  });
});

describe("formatTime", () => {
  it.each([
    [0, "0:00"],
    [7, "0:07"],
    [83, "1:23"],
    [83.47, "1:23.5"],
    [3723, "1:02:03"],
    [59.96, "1:00"],
  ])("%d → %s", (seconds, expected) => {
    expect(formatTime(seconds)).toBe(expected);
  });

  it("обратим с parseTime", () => {
    for (const seconds of [0, 1.5, 59, 61, 3599.9, 3600, 36000]) {
      expect(parseTime(formatTime(seconds))).toBe(seconds);
    }
  });
});

describe("formatDuration", () => {
  it.each([
    [10, "10 с"],
    [5.5, "5,5 с"],
    [90, "1 мин 30 с"],
    [600, "10 мин"],
    [3900, "1 ч 5 мин"],
  ])("%d → %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("formatTimeForFilename", () => {
  it.each([
    [3.5, "3.5s"],
    [60, "1m00s"],
    [3723, "1h02m03s"],
  ])("%d → %s", (seconds, expected) => {
    expect(formatTimeForFilename(seconds)).toBe(expected);
  });
});
