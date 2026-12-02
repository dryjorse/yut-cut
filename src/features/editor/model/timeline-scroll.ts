import type { PointerEvent as ReactPointerEvent } from "react";

/** Ширина колонки заголовков дорожек (класс w-36). */
export const HEADER_WIDTH = 144;

/*
 * Прокрутка таймлайна как в монтажных программах:
 * - колесо — по времени (влево/вправо), плавно; Shift+колесо — по дорожкам;
 *   Ctrl/Alt+колесо — масштаб (это в Timeline);
 * - «рука»: средняя кнопка где угодно или левая по пустому месту дорожки;
 * - автопрокрутка, когда при перетаскивании/обрезке/перемотке курсор у края.
 */

/** Timeline сообщает свой прокручиваемый контейнер. */
let scroller: HTMLElement | null = null;
export function registerScroller(el: HTMLElement) {
  scroller = el;
  return () => {
    if (scroller === el) scroller = null;
  };
}

/** X курсора, прижатый к видимой части дорожек (для перемотки за край). */
export function clampToLanes(clientX: number): number {
  const r = scroller?.getBoundingClientRect();
  if (!r) return clientX;
  return Math.min(r.right - 2, Math.max(r.left + HEADER_WIDTH, clientX));
}

/** Колесо мыши: шаг 100 px — едем к цели плавно; тачпад (мелкие шаги) — сразу. */
export function createSmoothScroll(el: HTMLElement) {
  let target: number | null = null;
  let raf = 0;
  const max = () => el.scrollWidth - el.clientWidth;

  const step = () => {
    raf = 0;
    if (target === null) return;
    const diff = target - el.scrollLeft;
    if (Math.abs(diff) < 1) {
      el.scrollLeft = target;
      target = null;
      return;
    }
    const before = el.scrollLeft;
    el.scrollLeft += Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.28);
    if (el.scrollLeft === before) {
      target = null; // упёрлись в край
      return;
    }
    raf = requestAnimationFrame(step);
  };

  return {
    by(dx: number, smooth: boolean) {
      if (!smooth) {
        target = null;
        el.scrollLeft += dx;
        return;
      }
      const base = target ?? el.scrollLeft;
      target = Math.min(max(), Math.max(0, base + dx));
      if (!raf) raf = requestAnimationFrame(step);
    },
    /** Прокрутку перехватили (полоса, «рука») — забыть цель. */
    cancel() {
      target = null;
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}

/**
 * «Рука»: тянем таймлайн за пустое место. Если курсор почти не сдвинулся —
 * это клик (onClick).
 */
export function beginPan(
  event: ReactPointerEvent | PointerEvent,
  onClick?: () => void,
) {
  const el = scroller;
  if (!el) return;
  event.preventDefault();
  const startX = event.clientX;
  const startY = event.clientY;
  const left = el.scrollLeft;
  const top = el.scrollTop;
  let moved = false;

  const onMove = (e: PointerEvent) => {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) {
      moved = true;
      el.dataset.panning = "";
    }
    el.scrollLeft = left - dx;
    el.scrollTop = top - dy;
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    delete el.dataset.panning;
    if (!moved) onClick?.();
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
}

/** Зона у края, где включается автопрокрутка, и наибольшая скорость, px/кадр. */
const EDGE = 56;
const MAX_SPEED = 22;

/**
 * Автопрокрутка у края на время жеста. move(x, y) — с каждым движением
 * курсора; onScroll вызывается после сдвига, чтобы жест пересчитал позицию
 * (курсор стоит, а время под ним изменилось).
 */
export function startEdgeScroll(onScroll: (x: number, y: number) => void) {
  let x = Number.NaN;
  let y = Number.NaN;
  let raf = 0;

  const tick = () => {
    const el = scroller;
    if (el && Number.isFinite(x)) {
      const r = el.getBoundingClientRect();
      const inBand = y >= r.top - EDGE && y <= r.bottom + EDGE;
      const left = r.left + HEADER_WIDTH;
      let speed = 0;
      if (inBand && x < left + EDGE)
        speed = -MAX_SPEED * Math.min(1, (left + EDGE - x) / EDGE);
      else if (inBand && x > r.right - EDGE)
        speed = MAX_SPEED * Math.min(1, (x - (r.right - EDGE)) / EDGE);
      if (speed !== 0) {
        const before = el.scrollLeft;
        el.scrollLeft += speed;
        if (el.scrollLeft !== before) onScroll(x, y);
      }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    move(nx: number, ny: number) {
      x = nx;
      y = ny;
    },
    stop() {
      cancelAnimationFrame(raf);
    },
  };
}
