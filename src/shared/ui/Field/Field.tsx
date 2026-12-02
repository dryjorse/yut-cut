import { useId, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface FieldControlProps {
  id: string;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
}

export interface FieldProps {
  label: ReactNode;
  /** Подсказка под полем; скрывается, когда есть ошибка. */
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  /** Контрол получает id и aria-атрибуты, связывающие его с подписью и ошибкой. */
  children: (control: FieldControlProps) => ReactNode;
}

export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-2xs font-medium text-fg-muted">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          className={cn("text-2xs", error ? "text-danger" : "text-fg-muted")}
          role={error ? "alert" : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
}
