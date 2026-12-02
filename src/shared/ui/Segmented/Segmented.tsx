import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
}

export interface SegmentedProps<T extends string> {
  /** Имя группы радиокнопок (уникально на странице). */
  name: string;
  label?: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

/*
 * Группа радиокнопок, оформленная сегментами. Выбор и фокус подсвечиваются
 * через :has() — без JS-переключения классов.
 */
export function Segmented<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
  className,
}: SegmentedProps<T>) {
  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <legend className="mb-1.5 text-2xs font-medium text-fg-muted">
          {label}
        </legend>
      )}
      <div className="flex flex-wrap gap-1 rounded-field border border-line bg-canvas p-1">
        {options.map((option) => (
          <label
            key={option.value}
            title={option.title}
            className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-2xs font-medium whitespace-nowrap text-fg-muted transition-colors select-none hover:text-fg has-checked:bg-surface-raised has-checked:text-fg has-focus-visible:outline-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed has-disabled:opacity-40"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
