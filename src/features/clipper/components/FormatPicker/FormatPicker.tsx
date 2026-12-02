import { Film, Music } from "lucide-react";
import { OUTPUT_OPTIONS, type OutputOption } from "../../lib/output-options";

export interface FormatPickerProps {
  value: OutputOption;
  onChange: (value: OutputOption) => void;
  maxHeight: number | null;
}

/*
 * Радиокнопки, оформленные сегментами. Выбор, фокус и блокировка
 * подсвечиваются через :has() (has-checked:, has-focus-visible:,
 * has-disabled:) — без JS-переключения классов.
 */
export function FormatPicker({
  value,
  onChange,
  maxHeight,
}: FormatPickerProps) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-2xs font-medium text-fg-muted">
        Формат и качество
      </legend>
      <div className="grid grid-cols-4 gap-1.5">
        {OUTPUT_OPTIONS.map((option) => {
          const unavailable =
            option.format === "mp4" &&
            option.quality > 480 &&
            maxHeight !== null &&
            maxHeight < option.quality;
          const Icon = option.format === "mp3" ? Music : Film;
          return (
            <label
              key={option.value}
              className="flex cursor-pointer flex-col items-center gap-0.5 rounded-field border border-line bg-canvas px-2 py-2 transition-colors select-none hover:border-line-strong has-checked:border-brand has-checked:bg-brand-soft has-checked:text-fg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed has-disabled:opacity-40"
            >
              <input
                type="radio"
                name="output"
                value={option.value}
                checked={value === option.value}
                disabled={unavailable}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span className="flex items-center gap-1 text-control font-semibold">
                <Icon className="size-3.5 text-fg-muted" aria-hidden />
                {option.label}
              </span>
              <span className="text-2xs text-fg-muted">{option.sub}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
