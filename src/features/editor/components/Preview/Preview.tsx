import { useEffect, useRef } from "react";
import { frameSize } from "@/shared/editor/project";
import { PreviewEngine } from "../../engine/preview-engine";
import { useEditorStore } from "../../model/editor-store";
import { registerPreviewRoot } from "../../model/preview-fullscreen";
import { TransformOverlay } from "./TransformOverlay";
import { Transport } from "./Transport";

/** Разрешение превью по короткой стороне — как у превью-копий медиа. */
const PREVIEW_SHORT_SIDE = 720;

export function Preview() {
  const aspect = useEditorStore((s) => s.project?.aspect ?? "16:9");
  const { width, height } = frameSize(aspect, PREVIEW_SHORT_SIDE);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PreviewEngine | null>(null);
  const sizeRef = useRef({ width, height });
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (rootRef.current) return registerPreviewRoot(rootRef.current);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width: w, height: h } = sizeRef.current;
    const engine = new PreviewEngine(canvas, w, h);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    sizeRef.current = { width, height };
    engineRef.current?.resize(width, height);
  }, [width, height]);

  return (
    <section
      ref={rootRef}
      aria-label="Превью"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas"
    >
      {/* Кадр вписывается в свободное место через container query units — без JS. */}
      <div
        className="grid min-h-0 flex-1 place-items-center p-4"
        style={{ containerType: "size" }}
      >
        <div
          className="relative shadow-2xl shadow-black/60"
          style={{
            width: `min(100cqw, 100cqh * ${width / height})`,
            aspectRatio: `${width} / ${height}`,
          }}
        >
          <canvas ref={canvasRef} className="block size-full bg-black" />
          <TransformOverlay width={width} height={height} />
        </div>
      </div>
      <Transport />
    </section>
  );
}
