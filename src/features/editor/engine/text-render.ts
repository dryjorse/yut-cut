import { textPixelSize, type Rect } from "@/shared/editor/geometry";
import { FONTS, type TextClip } from "@/shared/editor/project";

/*
 * Отрисовка текстового клипа. Одна функция и для превью, и для экспорта:
 * при экспорте каждый текст рисуется в PNG размером с кадр и накладывается
 * ffmpeg — шрифты и перенос строк совпадают один в один.
 */

const familyOf = (id: TextClip["style"]["font"]) =>
  FONTS.find((f) => f.id === id)?.family ?? "Inter Variable";

export function fontSpec(clip: TextClip, W: number, H: number): string {
  const px = textPixelSize(clip.style.size, clip.transform.scale, W, H);
  return `${clip.style.bold ? 700 : 400} ${px.toFixed(2)}px "${familyOf(clip.style.font)}"`;
}

interface TextLayout {
  lines: { text: string; width: number }[];
  px: number;
  lineHeight: number;
  rect: Rect;
  padX: number;
  padY: number;
}

function layout(
  ctx: CanvasRenderingContext2D,
  clip: TextClip,
  W: number,
  H: number,
): TextLayout {
  const px = textPixelSize(clip.style.size, clip.transform.scale, W, H);
  ctx.font = fontSpec(clip, W, H);
  const lines = (clip.text || " ")
    .split("\n")
    .map((text) => ({ text, width: ctx.measureText(text).width }));
  const lineHeight = px * 1.2;
  const padX = clip.style.background ? px * 0.4 : 0;
  const padY = clip.style.background ? px * 0.2 : 0;
  const width = Math.max(...lines.map((l) => l.width)) + padX * 2;
  const height = lines.length * lineHeight + padY * 2;
  const rect = {
    x: clip.transform.x * W - width / 2,
    y: clip.transform.y * H - height / 2,
    width,
    height,
  };
  return { lines, px, lineHeight, rect, padX, padY };
}

/** Прямоугольник текста в координатах кадра — для рамки выделения. */
export function textRect(
  ctx: CanvasRenderingContext2D,
  clip: TextClip,
  W: number,
  H: number,
): Rect {
  return layout(ctx, clip, W, H).rect;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  clip: TextClip,
  W: number,
  H: number,
  alpha: number,
) {
  if (alpha <= 0) return;
  const { lines, px, lineHeight, rect, padX, padY } = layout(ctx, clip, W, H);
  const { style } = clip;
  ctx.save();
  ctx.globalAlpha = alpha;

  if (style.background) {
    ctx.fillStyle = style.background;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, px * 0.2);
    ctx.fill();
  }

  ctx.font = fontSpec(clip, W, H);
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align;
  const innerLeft = rect.x + padX;
  const innerRight = rect.x + rect.width - padX;
  const x =
    style.align === "left"
      ? innerLeft
      : style.align === "right"
        ? innerRight
        : rect.x + rect.width / 2;
  const strokePx = (style.strokeWidth * px) / Math.max(1, style.size);

  lines.forEach((line, i) => {
    const y = rect.y + padY + lineHeight * (i + 0.5);
    if (style.strokeWidth > 0) {
      ctx.lineJoin = "round";
      ctx.lineWidth = strokePx * 2; // половину штриха закроет заливка
      ctx.strokeStyle = style.strokeColor;
      ctx.strokeText(line.text, x, y);
    }
    ctx.fillStyle = style.color;
    ctx.fillText(line.text, x, y);
  });
  ctx.restore();
}

/** Дождаться шрифтов текстов — иначе первый кадр/PNG нарисуется запасным шрифтом. */
export async function ensureFonts(clips: TextClip[]): Promise<void> {
  const specs = new Set(
    clips.map(
      (c) => `${c.style.bold ? 700 : 400} 32px "${familyOf(c.style.font)}"`,
    ),
  );
  await Promise.all(
    [...specs].map((spec) =>
      document.fonts.load(spec, "АБВ abc").catch(() => []),
    ),
  );
}

/** PNG кадра W×H с одним текстом (без прозрачности/фейдов — их добавит ffmpeg). */
export async function renderTextPng(
  clip: TextClip,
  W: number,
  H: number,
): Promise<string> {
  await ensureFonts([clip]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas недоступен");
  drawText(ctx, clip, W, H, 1);
  return canvas.toDataURL("image/png");
}
