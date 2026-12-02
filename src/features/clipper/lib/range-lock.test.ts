import { describe, expect, it } from "vitest";
import { lockAction } from "./range-lock";

describe("lockAction (фрагмент 10–20 с)", () => {
  it.each([
    [15, true, "none"],
    [15, false, "none"],
    [10, false, "none"],
    [20.1, false, "none"],
    [9.8, true, "none"],
  ] as const)("%d с, играет=%s → %s", (time, playing, expected) => {
    expect(lockAction(time, 10, 20, playing)).toBe(expected);
  });

  it.each([true, false])("раньше начала → на начало (играет=%s)", (playing) => {
    expect(lockAction(3, 10, 20, playing)).toBe("seek-to-start");
  });

  it("играет и дошёл до конца → пауза на конце", () => {
    expect(lockAction(20, 10, 20, true)).toBe("pause-at-end");
    expect(lockAction(45, 10, 20, true)).toBe("pause-at-end");
  });

  it("на паузе далеко за концом → на начало", () => {
    expect(lockAction(45, 10, 20, false)).toBe("seek-to-start");
  });
});
