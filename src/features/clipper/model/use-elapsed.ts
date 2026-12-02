import { useEffect, useState } from "react";

/** Секунды с момента, когда `active` стал true; сбрасывается при выключении. */
export function useElapsed(active: boolean): number {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!active) return;
    const startedAt = Date.now();
    const id = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt) / 1000)),
      500,
    );
    return () => {
      window.clearInterval(id);
      setElapsed(0);
    };
  }, [active]);

  return elapsed;
}
