import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  // Фронт ходит на свой origin, прокси пересылает /api на локальный
  // сервер нарезки (server/index.ts). Нарезка длится десятки секунд —
  // таймауты прокси отключены.
  const apiProxy: Record<string, ProxyOptions> = {
    "/api": {
      target: `http://localhost:${env.API_PORT || "8787"}`,
      changeOrigin: true,
      timeout: 0,
      proxyTimeout: 0,
    },
  };

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    // Все зависимости фронта — в один проход оптимизатора. Иначе при первом
    // запуске lucide-react собирается отдельно, со своей копией React
    // («Invalid hook call»).
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "lucide-react",
        "class-variance-authority",
        "clsx",
        "tailwind-merge",
        "zod",
        "react-router",
        "zustand",
      ],
    },
    server: { port: 5174, proxy: apiProxy },
    preview: { port: 4174, proxy: apiProxy },
  };
});
