// Запуск Vitest из настоящего пути проекта.
//
// На Windows проект часто открыт как `c:\…` (VS Code, Git Bash), а Vitest
// нормализует корень до `C:\…`. Тогда раннер и тесты грузят `vitest` по путям
// с разным регистром буквы диска — получаются два экземпляра модуля и ошибка
// «Vitest failed to find the runner». Дочерний процесс с cwd из realpath
// убирает расхождение; на macOS/Linux обёртка ничего не меняет.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const cwd = realpathSync.native(process.cwd());
const bin = join(cwd, "node_modules", "vitest", "vitest.mjs");

const { status, error } = spawnSync(
  process.execPath,
  [bin, ...process.argv.slice(2)],
  {
    cwd,
    stdio: "inherit",
    env: { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" },
  },
);

if (error) throw error;
process.exit(status ?? 1);
