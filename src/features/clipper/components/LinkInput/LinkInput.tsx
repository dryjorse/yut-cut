import { ClipboardPaste, Link2, X } from "lucide-react";
import { Button, Field, TextInput } from "@/shared/ui";

export interface LinkInputProps {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
}

const canPaste = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.clipboard?.readText === "function";

export function LinkInput({ value, onChange, error }: LinkInputProps) {
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChange(text.trim());
    } catch {
      // Пользователь не дал доступ к буферу — вставит сам.
    }
  };

  return (
    <Field
      label="Ссылка на ролик YouTube"
      error={error}
      hint="youtube.com/watch, youtu.be, shorts — отметка ?t= подставится в начало"
    >
      {(control) => (
        <TextInput
          {...control}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder="https://www.youtube.com/watch?v=…"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12"
          startAdornment={<Link2 className="size-4" aria-hidden />}
          endAdornment={
            value ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Очистить ссылку"
                onClick={() => onChange("")}
              >
                <X className="size-4" aria-hidden />
              </Button>
            ) : (
              canPaste() && (
                <Button variant="ghost" size="sm" onClick={() => void paste()}>
                  <ClipboardPaste className="size-3.5" aria-hidden />
                  Вставить
                </Button>
              )
            )
          }
        />
      )}
    </Field>
  );
}
