import { Scissors } from "lucide-react";
import { useRef, useState } from "react";
import type { VideoInfo } from "@/shared/api";
import { formatTime } from "@/shared/lib/time";
import {
  canonicalYoutubeUrl,
  type YoutubeLink,
} from "@/shared/lib/youtube-url";
import { Alert, Button, Panel } from "@/shared/ui";
import { useCreateClip } from "../../api/clipper-api";
import { errorMessage } from "../../lib/error-message";
import { checkRange } from "../../lib/range";
import { useElapsed } from "../../model/use-elapsed";
import { useYoutubePlayer } from "../../model/use-youtube-player";
import { ClipResult } from "../ClipResult/ClipResult";
import {
  defaultOutput,
  OUTPUT_OPTIONS,
  type OutputOption,
} from "../../lib/output-options";
import { FormatPicker } from "../FormatPicker/FormatPicker";
import { PlayerPreview } from "../PlayerPreview/PlayerPreview";
import { RangeControls } from "../RangeControls/RangeControls";

export interface ClipEditorProps {
  link: YoutubeLink;
  info: VideoInfo | undefined;
}

const DEFAULT_LENGTH = 10;

/**
 * Редактор одного ролика. Монтируется с key={videoId}: смена ролика
 * сбрасывает интервал и результат без эффектов.
 */
export function ClipEditor({ link, info }: ClipEditorProps) {
  const initialStart = link.start ?? 0;
  const [startText, setStartText] = useState(formatTime(initialStart));
  const [endText, setEndText] = useState(
    formatTime(initialStart + DEFAULT_LENGTH),
  );
  const [output, setOutput] = useState<OutputOption | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [lockPlayer, setLockPlayer] = useState(true);
  const resultRef = useRef<HTMLElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);

  const player = useYoutubePlayer(
    playerContainerRef,
    link.videoId,
    initialStart,
  );
  const createClip = useCreateClip();
  const elapsed = useElapsed(createClip.isPending);

  const duration = info?.duration ?? null;
  const range = checkRange(startText, endText, duration, submitted);
  const effectiveOutput = output ?? defaultOutput(info?.maxHeight ?? null);
  const option =
    OUTPUT_OPTIONS.find((o) => o.value === effectiveOutput) ??
    OUTPUT_OPTIONS[0];

  const submit = () => {
    setSubmitted(true);
    if (range.start === null || range.end === null || range.length === null)
      return;
    if (!option) return;
    player.stopRange();
    createClip.mutate(
      {
        url: canonicalYoutubeUrl(link.videoId),
        start: Math.round(range.start * 10) / 10,
        end: Math.round(range.end * 10) / 10,
        format: option.format,
        quality: option.quality,
      },
      {
        onSuccess: () =>
          requestAnimationFrame(() =>
            resultRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            }),
          ),
      },
    );
  };

  const failure = createClip.isError ? errorMessage(createClip.error) : null;

  return (
    <div className="@container flex flex-col gap-4">
      <div className="grid gap-4 @4xl:grid-cols-5">
        <div className="@4xl:col-span-3">
          <PlayerPreview
            containerRef={playerContainerRef}
            player={player}
            duration={duration}
            start={range.start}
            end={range.end}
            locked={lockPlayer}
            onLockedChange={setLockPlayer}
          />
        </div>

        <Panel className="flex flex-col gap-5 p-4 sm:p-5 @4xl:col-span-2">
          <RangeControls
            startText={startText}
            endText={endText}
            onStartChange={setStartText}
            onEndChange={setEndText}
            range={range}
            duration={duration}
            player={player}
          />

          <FormatPicker
            value={effectiveOutput}
            onChange={setOutput}
            maxHeight={info?.maxHeight ?? null}
          />

          <div className="mt-auto flex flex-col gap-3">
            {failure && (
              <Alert>
                {failure.title}
                {failure.detail && (
                  <p className="mt-1 text-2xs break-words text-fg-muted">
                    {failure.detail}
                  </p>
                )}
              </Alert>
            )}
            <Button
              size="lg"
              block
              loading={createClip.isPending}
              disabled={info?.isLive === true}
              onClick={submit}
            >
              {!createClip.isPending && (
                <Scissors className="size-4" aria-hidden />
              )}
              {createClip.isPending ? `Вырезаю… ${elapsed} с` : "Вырезать"}
            </Button>
            {createClip.isPending && (
              <p className="text-center text-2xs text-fg-muted" role="status">
                Скачиваю только нужный кусок и режу точно по кадру — обычно 5–30
                секунд.
              </p>
            )}
          </div>
        </Panel>
      </div>

      {createClip.data && <ClipResult ref={resultRef} clip={createClip.data} />}
    </div>
  );
}
