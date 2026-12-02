import { useState } from "react";
import { parseYoutubeUrl } from "@/shared/lib/youtube-url";
import { Panel } from "@/shared/ui";
import { useVideoInfo } from "../../api/clipper-api";
import { ClipEditor } from "../ClipEditor/ClipEditor";
import { LinkInput } from "../LinkInput/LinkInput";
import { VideoMeta } from "../VideoMeta/VideoMeta";

const STEPS = [
  "Вставьте ссылку на ролик",
  "Отметьте начало и конец — вручную или кнопкой ⌖ из плеера",
  "Нажмите «Вырезать» и скачайте фрагмент",
];

export function ClipperScreen() {
  // ?url=… в адресе страницы — удобно для закладок и букмарклета.
  const [url, setUrl] = useState(
    () => new URLSearchParams(window.location.search).get("url") ?? "",
  );
  const link = parseYoutubeUrl(url);
  const info = useVideoInfo(link?.videoId ?? null);

  const linkError =
    url.trim() && !link ? "Не похоже на ссылку на ролик YouTube" : null;

  return (
    <div className="flex min-h-full flex-col bg-backdrop">
      <section className="mx-auto w-full max-w-6xl px-4 pt-8 pb-5 sm:px-6">
        <h1 className="text-display font-bold tracking-tight">Нарезка</h1>
        <p className="text-control text-fg-muted">
          Точные фрагменты из YouTube в MP4 и MP3
        </p>
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 pb-10 sm:px-6">
        <Panel className="flex flex-col gap-4 p-4 sm:p-5">
          <LinkInput value={url} onChange={setUrl} error={linkError} />
          {link && (
            <VideoMeta
              info={info.data}
              loading={info.isPending}
              error={info.error}
            />
          )}
        </Panel>

        {link ? (
          <ClipEditor key={link.videoId} link={link} info={info.data} />
        ) : (
          <ol className="grid gap-3 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="flex items-start gap-3 rounded-panel border border-dashed border-line p-4 text-control text-fg-muted"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-raised font-mono text-2xs text-fg">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        )}
      </div>

      <footer className="px-4 pb-6 text-center text-2xs text-fg-muted">
        Работает локально через yt-dlp и ffmpeg. Готовые файлы хранятся час.
      </footer>
    </div>
  );
}
