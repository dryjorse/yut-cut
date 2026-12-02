import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { Spinner } from "../Spinner/Spinner";
import { buttonVariants, type ButtonVariantProps } from "./button-variants";

export interface ButtonProps
  extends ComponentProps<"button">, ButtonVariantProps {
  /** Показать спиннер и заблокировать повторное нажатие. */
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  block,
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
