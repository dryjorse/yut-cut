import { useEffect, useState } from "react";
import { mediaAssetUrl } from "@/shared/api";

const cache = new Map<string, Promise<Uint8Array>>();

function loadWaveform(mediaId: string): Promise<Uint8Array> {
  let promise = cache.get(mediaId);
  if (!promise) {
    promise = fetch(mediaAssetUrl(mediaId, "waveform"))
      .then((r) =>
        r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))),
      )
      .then((buffer) => new Uint8Array(buffer));
    promise.catch(() => cache.delete(mediaId));
    cache.set(mediaId, promise);
  }
  return promise;
}

/** Пики волны файла (байт 0..255 на пик), кэш на всю сессию. */
export function useWaveform(mediaId: string | null): Uint8Array | null {
  const [peaks, setPeaks] = useState<{ id: string; data: Uint8Array } | null>(
    null,
  );
  useEffect(() => {
    if (!mediaId) return;
    let alive = true;
    loadWaveform(mediaId).then(
      (data) => alive && setPeaks({ id: mediaId, data }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [mediaId]);
  return peaks && peaks.id === mediaId ? peaks.data : null;
}
