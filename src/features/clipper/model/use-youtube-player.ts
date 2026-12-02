import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

/*
 * Встроенный плеер YouTube через IFrame Player API.
 * https://developers.google.com/youtube/iframe_api_reference
 */

interface YTPlayer {
  getCurrentTime(): number;
  getPlayerState(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
}

interface YTPlayerOptions {
  videoId: string;
  width: string;
  height: string;
  playerVars: Record<string, number>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
  };
}

interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const PLAYER_STATE_PLAYING = 1;
const PLAYER_STATE_PAUSED = 2;
const PLAYER_STATE_BUFFERING = 3;
const PLAYER_STATE_ENDED = 0;

let apiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      script.remove();
      reject(new Error("Не удалось загрузить плеер YouTube"));
    };
    document.head.append(script);
  });
  return apiPromise;
}

export interface YoutubePlayerControls {
  ready: boolean;
  failed: boolean;
  /** Идёт проигрывание выбранного фрагмента. */
  rangePlaying: boolean;
  getCurrentTime: () => number | null;
  /** Играет или буферизуется перед проигрыванием. */
  isPlaying: () => boolean;
  seekTo: (seconds: number) => void;
  play: () => void;
  pause: () => void;
  playRange: (start: number, end: number) => void;
  stopRange: () => void;
}

export function useYoutubePlayer(
  containerRef: RefObject<HTMLDivElement | null>,
  videoId: string,
  startSeconds: number,
): YoutubePlayerControls {
  const playerRef = useRef<YTPlayer | null>(null);
  const timerRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rangePlaying, setRangePlaying] = useState(false);
  // Стартовая отметка нужна только при создании плеера.
  const initialStart = useRef(startSeconds);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const stopRange = useCallback(() => {
    clearTimer();
    playerRef.current?.pauseVideo();
    setRangePlaying(false);
  }, [clearTimer]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    // Плеер заменяет элемент своим iframe — отдаём ему узел вне React.
    const host = document.createElement("div");
    container.append(host);

    loadYouTubeApi().then(
      (YT) => {
        if (cancelled) return;
        playerRef.current = new YT.Player(host, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            start: Math.floor(initialStart.current),
            rel: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (!cancelled) setReady(true);
            },
            onStateChange: ({ data }) => {
              if (data === PLAYER_STATE_PAUSED || data === PLAYER_STATE_ENDED) {
                clearTimer();
                setRangePlaying(false);
              }
            },
          },
        });
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );

    return () => {
      cancelled = true;
      clearTimer();
      playerRef.current?.destroy();
      playerRef.current = null;
      container.replaceChildren();
    };
  }, [containerRef, videoId, clearTimer]);

  const getCurrentTime = useCallback(
    () => playerRef.current?.getCurrentTime() ?? null,
    [],
  );

  const isPlaying = useCallback(() => {
    const state = playerRef.current?.getPlayerState();
    return state === PLAYER_STATE_PLAYING || state === PLAYER_STATE_BUFFERING;
  }, []);

  const seekTo = useCallback((seconds: number) => {
    playerRef.current?.seekTo(seconds, true);
  }, []);

  const play = useCallback(() => playerRef.current?.playVideo(), []);
  const pause = useCallback(() => playerRef.current?.pauseVideo(), []);

  const playRange = useCallback(
    (start: number, end: number) => {
      const player = playerRef.current;
      if (!player) return;
      clearTimer();
      player.seekTo(start, true);
      player.playVideo();
      setRangePlaying(true);
      timerRef.current = window.setInterval(() => {
        if (player.getCurrentTime() >= end) stopRange();
      }, 100);
    },
    [clearTimer, stopRange],
  );

  return {
    ready,
    failed,
    rangePlaying,
    getCurrentTime,
    isPlaying,
    seekTo,
    play,
    pause,
    playRange,
    stopRange,
  };
}
