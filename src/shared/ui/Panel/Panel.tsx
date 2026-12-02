import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

/** Карточка: фон surface, граница line, радиус 12px. */
export function Panel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-panel border border-line bg-surface/90 backdrop-blur-sm",
        className,
      )}
      {...props}
    />
  );
}
