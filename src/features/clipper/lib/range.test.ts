import { describe, expect, it } from "vitest";
import { checkRange } from "./range";

describe("checkRange", () => {
  it("валидный интервал считает длину", () => {
    expect(checkRange("1:00", "1:10", 600, false)).toMatchObject({
      start: 60,
      end: 70,
      length: 10,
      startError: null,
      endError: null,
    });
  });

  it("пустые поля — ошибка только после отправки", () => {
    expect(checkRange("", "", null, false).startError).toBeNull();
    expect(checkRange("", "", null, true).startError).toBe("Укажите начало");
  });

  it("конец раньше начала", () => {
    expect(checkRange("1:10", "1:00", null, false).endError).toBe(
      "Конец должен быть позже начала",
    );
  });

  it("выход за длительность ролика", () => {
    expect(checkRange("11:00", "11:10", 600, false).startError).toBe(
      "Ролик длится 10:00",
    );
  });

  it("слишком длинный фрагмент", () => {
    expect(checkRange("0", "10:01", null, false).endError).toMatch(
      /Не длиннее/,
    );
  });
});
