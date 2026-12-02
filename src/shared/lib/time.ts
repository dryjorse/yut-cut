/*
 * Таймкоды в форматах YouTube.
 *
 * Принимаем: «1:23:45», «23:45», «83», «83.5», «1h2m3s», «2m», «90s», «1ч 2м 3с».
 * Секунды могут быть дробными (точное время из плеера).
 */

const UNIT_SECONDS: Record<string, number> = {
  h: 3600,
  ч: 3600,
  m: 60,
  м: 60,
  s: 1,
  с: 1,
};

const COLON_RE = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:[.,]\d+)?)$/;
const UNITS_RE = /^(?:(\d+(?:[.,]\d+)?)\s*([hчmмsс])\s*)+$/i;
const UNIT_PART_RE = /(\d+(?:[.,]\d+)?)\s*([hчmмsс])/gi;

const toNumber = (value: string) => Number(value.replace(",", "."));

/** Разбирает таймкод в секунды. Пустая или неверная строка — `null`. */
export function parseTime(input: string): number | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;

  const colon = COLON_RE.exec(value);
  if (colon) {
    const parts = colon
      .slice(1)
      .filter((part): part is string => part !== undefined)
      .map(toNumber);
    // «1:2:3» → [1, 2, 3], «2:3» → [2, 3], «3» → [3]
    const [s = 0, m = 0, h = 0] = parts.reverse();
    if (parts.length > 1 && s >= 60) return null;
    if (parts.length > 2 && m >= 60) return null;
    return h * 3600 + m * 60 + s;
  }

  if (UNITS_RE.test(value.replace(/\s+/g, ""))) {
    let total = 0;
    for (const [, amount = "0", unit = "s"] of value.matchAll(UNIT_PART_RE)) {
      total += toNumber(amount) * (UNIT_SECONDS[unit] ?? 0);
    }
    return total;
  }

  return null;
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * Секунды → «1:02:03» / «2:03» / «0:03.5». Дробная часть — до десятых и
 * только если она есть.
 */
export function formatTime(totalSeconds: number): string {
  const tenths = Math.round(Math.max(0, totalSeconds) * 10);
  const whole = Math.floor(tenths / 10);
  const fraction = tenths % 10;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;

  const secondsPart = fraction ? `${pad(s)}.${fraction}` : pad(s);
  return h ? `${h}:${pad(m)}:${secondsPart}` : `${m}:${secondsPart}`;
}

/** Компактная длительность для подписей: «10 с», «1 мин 30 с», «1 ч 5 мин». */
export function formatDuration(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds * 10) / 10;
  if (rounded < 60) return `${String(rounded).replace(".", ",")} с`;
  const whole = Math.round(rounded);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return [h && `${h} ч`, m && `${m} мин`, s && `${s} с`]
    .filter(Boolean)
    .join(" ");
}

/** Таймкод для имени файла: «1h02m03s», «2m03s», «3.5s». */
export function formatTimeForFilename(totalSeconds: number): string {
  const tenths = Math.round(Math.max(0, totalSeconds) * 10);
  const whole = Math.floor(tenths / 10);
  const fraction = tenths % 10;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const sec = `${h || m ? pad(s) : s}${fraction ? `.${fraction}` : ""}s`;
  if (h) return `${h}h${pad(m)}m${sec}`;
  if (m) return `${m}m${sec}`;
  return sec;
}
