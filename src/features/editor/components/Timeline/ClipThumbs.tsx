import { mediaAssetUrl, type Media } from "@/shared/api";

export interface ClipThumbsProps {
  media: Media;
  from: number;
  duration: number;
  zoom: number;
  height: number;
}

const MAX_TILES = 200;

/** Кадры раскадровки вдоль клипа: каждая плитка — ближайший кадр к своему времени. */
export function ClipThumbs({
  media,
  from,
  duration,
  zoom,
  height,
}: ClipThumbsProps) {
  const thumbs = media.thumbs;
  if (!thumbs) return null;
  const scale = height / thumbs.height;
  const tileWidth = Math.max(8, thumbs.width * scale);
  const width = duration * zoom;
  const count = Math.min(MAX_TILES, Math.ceil(width / tileWidth));
  const url = `url(${mediaAssetUrl(media.id, "thumbs")})`;

  return (
    <div className="absolute inset-0 flex overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const time = from + ((i + 0.5) * tileWidth) / zoom;
        const index = Math.min(
          thumbs.count - 1,
          Math.max(0, Math.floor(time / thumbs.interval)),
        );
        return (
          <div
            key={i}
            className="h-full shrink-0 bg-no-repeat opacity-80"
            style={{
              width: tileWidth,
              backgroundImage: url,
              backgroundSize: `${thumbs.count * thumbs.width * scale}px ${height}px`,
              backgroundPositionX: -index * thumbs.width * scale,
            }}
          />
        );
      })}
    </div>
  );
}
