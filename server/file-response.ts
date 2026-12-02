import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

export interface ServedFile {
  path: string;
  size: number;
  mime: string;
  /** Имя для Content-Disposition; без него заголовок не ставится. */
  filename?: string;
}

/** RFC 5987: имя файла в UTF-8 + ASCII-запасной вариант для старых клиентов. */
function contentDisposition(type: "inline" | "attachment", filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** Отдаёт файл с поддержкой Range — нужно <video> для перемотки. */
export function fileResponse(
  file: ServedFile,
  rangeHeader: string | undefined,
  download: boolean,
  cacheSeconds = 3600,
): Response {
  const headers = new Headers({
    "Content-Type": file.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": `private, max-age=${cacheSeconds}`,
  });
  if (file.filename) {
    headers.set(
      "Content-Disposition",
      contentDisposition(download ? "attachment" : "inline", file.filename),
    );
  }

  let start = 0;
  let end = file.size - 1;
  let status = 200;

  const match = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader) : null;
  if (match) {
    const [, from = "", to = ""] = match;
    if (from) {
      start = Number(from);
      if (to) end = Math.min(Number(to), end);
    } else if (to) {
      start = Math.max(0, file.size - Number(to));
    }
    if (start > end || start >= file.size) {
      headers.set("Content-Range", `bytes */${file.size}`);
      return new Response(null, { status: 416, headers });
    }
    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${file.size}`);
  }

  headers.set("Content-Length", String(Math.max(0, end - start + 1)));
  if (file.size === 0) return new Response(null, { status, headers });
  const stream = Readable.toWeb(createReadStream(file.path, { start, end }));
  // Readable.toWeb возвращает ReadableStream из node:stream/web — в рантайме это
  // тот же класс, что глобальный, расходятся только объявления типов.
  return new Response(stream as ReadableStream, { status, headers });
}
