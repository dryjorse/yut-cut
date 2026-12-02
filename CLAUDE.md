# YT Cutter

Локальная утилита из двух разделов:

- **Нарезка** (`/`) — ссылка на YouTube + начало/конец → точный фрагмент в MP4 (480/720/1080p) или MP3.
- **Редактор** (`/editor`, `/editor/:id`) — монтаж как в CapCut: магнитная основная дорожка, слои
  наложения («картинка в картинке», текст), звуковые дорожки с фейдами, переходы, обрезка/разрез,
  drag-and-drop с прилипанием, экспорт в MP4 через ffmpeg.

Архитектура — облегчённая копия `../binance-trading-arena`.

## Устройство

- `src/` — Vite SPA (React 19, TS strict, Tailwind 4, TanStack Query, zustand, react-router 7).
  Слои `app → pages → features → shared` (ESLint `no-restricted-imports`), фича импортируется
  только через свой `index.ts`. Экраны грузятся лениво (`app/router.tsx`).
  - `features/clipper/` — нарезка (плеер YouTube IFrame API, валидация интервала, «В редактор»).
  - `features/editor/` — редактор:
    - `lib/timeline-ops.ts` — **чистые операции** над проектом (вставка, перенос, обрезка, разрез,
      удаление, авто-новая дорожка при наложении). После каждой — `normalize()`.
    - `model/editor-store.ts` — zustand: проект, история (undo/redo, склейка правок по ключу),
      выделение, курсор, зум, состояние перетаскивания. `model/timeline-drag.ts` — общий
      drag-and-drop клипов и файлов медиатеки (цель ищется по `data-drop-row` под курсором).
      `model/panel-layout.ts` — размеры панелей (zustand `persist` в localStorage), их меняют
      разделители `EditorScreen/Splitter.tsx`; `model/preview-fullscreen.ts` — превью во весь экран (F).
    - `engine/` — превью: `compositor.ts` (кадр на canvas), `preview-engine.ts` (часы, пул
      `<video>`/`<audio>` на клип, Web Audio), `text-render.ts` (текст; он же рисует PNG для экспорта).
  - `shared/editor/` — модель проекта (zod), раскладка магнитной дорожки (`layout.ts`), геометрия
    кадра, огибающие фейдов. **Общие для превью и экспорта** — сервер импортирует их же.
  - `shared/api/` — контракты: `contract.ts` (нарезка + коды ошибок), `media-contract.ts`,
    `export-contract.ts`; `http.ts` — `requestJson`/`requestEmpty`.
  - `app/styles/index.css` — дизайн-токены в `@theme`. Arbitrary values (`[...]`) запрещены:
    нужен цвет/размер — добавь токен. Динамические позиции (клипы, курсор) — inline style.
- `server/` — Hono на Node (`tsx`), порт 8787; Vite проксирует `/api`.
  - `routes/cutter.ts` — `GET /api/info`, `POST /api/clips`, `GET /api/clips/:id/file` (`.clips/`, 1 час).
  - `routes/media.ts` — медиатека: загрузка потоком (`POST /api/media?name=`), импорт фрагмента
    (`POST /api/media/from-clip`), `GET /api/media/:id/{proxy|original|thumbs|waveform}`, удаление
    (409 `media_in_use`, `?force=1`). `media/process.ts` — очередь подготовки: ffprobe, превью-копия
    720p (ключевой кадр каждые 0,5 с), раскадровка-полоса, волна (байт на пик, 50/с).
  - `routes/projects.ts` — CRUD проектов (`data/projects/*.json`, сервер заново раскладывает основную).
  - `routes/exports.ts` + `render/build-graph.ts` — проект → входы и `filter_complex` (чистая функция,
    с тестами), `render/export-jobs.ts` — задача ffmpeg с прогрессом, `data/exports/` (сутки).
  - Данные редактора — `data/` (в .gitignore): `media/<id>/`, `projects/`, `exports/`.
- Бинарники: `yt-dlp.exe` — `youtube-dl-exec`, `ffmpeg` — `ffmpeg-static`, `ffprobe` —
  `@ffprobe-installer/ffprobe`. Переопределение: `YT_DLP_PATH`, `FFMPEG_PATH`, `FFPROBE_PATH`, `DATA_DIR`.

## Превью = экспорт

Любое изменение композиции делается в двух местах согласованно: `engine/compositor.ts` (canvas) и
`server/render/build-graph.ts` (ffmpeg). Общие формулы — в `shared/editor/` (`placeRect`,
`visualAlpha`, `audioGain`/`audioFades`, `layoutMain`). Переходы повторяют `xfade` (progress 1 → 0).
Текст в экспорт идёт PNG-кадром, нарисованным `renderTextPng` в браузере.

## Команды

- `npm run dev` — фронт (http://localhost:5174) + сервер одной командой
- `npm run check` — типы + линтер + тесты (`src/**` и `server/**`); `npm test` — через `scripts/vitest.mjs`
- Сломалась загрузка с YouTube → `node_modules/youtube-dl-exec/bin/yt-dlp.exe -U`

## Правила

- css-first: container queries/units, `:has()`/`aria-*` варианты вместо JS. JS — только для
  drag-and-drop, canvas и таймлайна (позиции от зума).
- Тексты только на русском, прямо в компонентах (i18n сознательно нет).
- Ошибки сервера — `{ error: { code, message } }`, коды в `API_ERROR_CODES`; фронт ветвится по `code`.
- URL в yt-dlp всегда канонический (`canonicalYoutubeUrl`) и после `--`.
- Ключ склейки истории для жестов — `gestureKey()`, не `Date.now()` (правило react-hooks/purity).
- В heredoc через Bash `\\` схлопывается в `\` — файлы с регулярками пиши через Write/Edit.
