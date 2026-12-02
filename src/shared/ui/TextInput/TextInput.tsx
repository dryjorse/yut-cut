import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/*
 * На телефоне шрифт 16px — меньший iOS Safari увеличивает при фокусе.
 * Подсветка ошибки — через aria-invalid, без JS-переключения классов.
 */
export const inputClasses =
  "h-10 w-full min-w-0 rounded-field border border-line bg-canvas px-3 text-base text-fg transition-colors outline-none placeholder:text-fg-muted/60 hover:border-line-strong focus-visible:border-brand focus-visible:outline-none disabled:opacity-50 aria-invalid:border-danger sm:text-sm";

export interface TextInputProps extends ComponentProps<"input"> {
  /** Элементы слева/справа внутри поля: иконка, кнопка. */
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
}

export function TextInput({
  className,
  startAdornment,
  endAdornment,
  ...props
}: TextInputProps) {
  if (!startAdornment && !endAdornment)
    return <input className={cn(inputClasses, className)} {...props} />;

  return (
    <div className="relative">
      {startAdornment && (
        <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-fg-muted">
          {startAdornment}
        </div>
      )}
      <input
        className={cn(
          inputClasses,
          startAdornment && "ps-10",
          endAdornment && "pe-11",
          className,
        )}
        {...props}
      />
      {endAdornment && (
        <div className="absolute inset-y-0 end-0 flex items-center pe-1">
          {endAdornment}
        </div>
      )}
    </div>
  );
}
