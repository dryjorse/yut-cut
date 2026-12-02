import { describe, expect, it } from "vitest";
import { parseYoutubeUrl } from "./youtube-url";

const ID = "aqz-KE-bpKQ";

describe("parseYoutubeUrl", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&list=PL123&index=2`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
  ])("распознаёт %s", (url) => {
    expect(parseYoutubeUrl(url)).toEqual({ videoId: ID, start: null });
  });

  it.each([
    [`https://youtu.be/${ID}?t=90`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=1m30s`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=1h2m3s`, 3723],
    [`https://www.youtube.com/embed/${ID}?start=42`, 42],
  ])("читает отметку времени из %s", (url, start) => {
    expect(parseYoutubeUrl(url)?.start).toBe(start);
  });

  it.each([
    "",
    "привет",
    "https://example.com/watch?v=aqz-KE-bpKQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/@channel",
    "https://youtube.com.evil.com/watch?v=aqz-KE-bpKQ",
    "ftp://youtu.be/aqz-KE-bpKQ",
  ])("отклоняет «%s»", (url) => {
    expect(parseYoutubeUrl(url)).toBeNull();
  });
});
