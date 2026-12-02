import { LoaderCircle } from "lucide-react";
import { cn } from "@/shared/lib/cn";

export interface SpinnerProps {
  className?: string;
  /** Текст для скринридеров; без него спиннер декоративный. */
  label?: string;
}

export function Spinner({ className, label }: SpinnerProps) {
  return (
    <LoaderCircle
      className={cn("size-4 animate-spin", className)}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
