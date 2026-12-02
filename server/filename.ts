/** Убирает символы, запрещённые в именах файлов Windows. */
export function safeFilename(title: string, fallback = "file"): string {
  const cleaned = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  return cleaned.slice(0, 100) || fallback;
}

/** Только безопасные id из UUID/латиницы — защита от обхода путей. */
export const isSafeId = (id: string) => /^[\w-]{1,64}$/.test(id);
