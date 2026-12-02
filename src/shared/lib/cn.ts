import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge должен знать кастомные размеры текста из @theme, иначе
// `text-2xs` и `text-fg` он примет за один класс и выбросит первый.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["2xs", "control", "display"],
      radius: ["field", "panel"],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
