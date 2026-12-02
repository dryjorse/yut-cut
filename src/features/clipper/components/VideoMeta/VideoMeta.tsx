import { Clock } from "lucide-react";
import type { VideoInfo } from "@/shared/api";
import { formatTime } from "@/shared/lib/time";
import { Alert, Spinner } from "@/shared/ui";
import { errorMessage } from "../../lib/error-message";

export interface VideoMetaProps {
  info: VideoInfo | undefined;
  loading: boolean;
  error: unknown;
}

export function VideoMeta({ info, loading, error }: VideoMetaProps) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 text-control text-fg-muted">
        <Spinner />
        Загружаю данные ролика…
      </p>
    );
  }

  if (error) {
    const { title, detail } = errorMessage(error);
    return (
      <Alert>
        {title}
        {detail && <p className="mt-1 text-2xs text-fg-muted">{detail}</p>}
      </Alert>
    );
  }

  if (!info) return null;

  return (
    <div className="flex animate-fade-in flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="min-w-0 text-base font-semibold text-pretty">
        {info.title}
      </h2>
      <p className="flex items-center gap-2 text-control text-fg-muted">
        {info.channel && <span>{info.channel}</span>}
        {info.duration !== null && (
          <span className="flex items-center gap-1 font-mono">
            <Clock className="size-3.5" aria-hidden />
            {formatTime(info.duration)}
          </span>
        )}
        {info.isLive && <span className="text-brand">● LIVE</span>}
      </p>
    </div>
  );
}
