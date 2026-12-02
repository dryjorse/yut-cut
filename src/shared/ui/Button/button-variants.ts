import { cva, type VariantProps } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors select-none disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait",
  {
    variants: {
      variant: {
        primary:
          "bg-brand text-on-brand shadow-lg shadow-brand-soft hover:bg-brand-strong",
        secondary:
          "border border-line bg-surface-raised text-fg hover:border-line-strong",
        ghost: "text-fg-muted hover:bg-surface-raised hover:text-fg",
      },
      size: {
        sm: "h-8 px-3 text-2xs",
        md: "h-10 px-4 text-control",
        lg: "h-12 px-6 text-sm font-bold",
        icon: "size-8",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
