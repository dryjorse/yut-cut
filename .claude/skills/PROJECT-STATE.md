# PROJECT-STATE — YT Cutter

Индекс проекта: одна строка на запись. Подробности — в `CLAUDE.md`.

_Обновлено: 2026-12-02 — «В редактор» без перехода, только в медиатеку; просмотр медиа в окне; прокрутка таймлайна (колесо, «рука», автопрокрутка у края); «Удалить слева/справа» (Q/W) в редакторе. 2026-12-01 — видеоредактор (`/editor`), роутер и слой pages, медиатека/проекты/экспорт на сервере._

## Компоненты (все клиентские, Vite SPA)

- `App` — `src/app/App.tsx` — QueryClientProvider + RouterProvider
- `AppLayout` — `src/app/layouts/AppLayout.tsx` — шапка с вкладками «Нарезка»/«Редактор», Outlet
- `RouteError` — `src/app/routes/RouteError.tsx` — 404/ошибка маршрута
- `CutterPage`, `ProjectsPage`, `EditorPage` — `src/pages/*Page/` — экраны маршрутов (lazy)
- `ClipperScreen` — `src/features/clipper/components/ClipperScreen/` — заголовок, ввод ссылки, редактор или подсказки
- `LinkInput` — `…/clipper/components/LinkInput/` — поле ссылки с кнопками «Вставить»/очистить
- `VideoMeta` — `…/clipper/components/VideoMeta/` — название, канал, длительность или ошибка загрузки
- `ClipEditor` — `…/clipper/components/ClipEditor/` — состояние интервала и формата, кнопка «Вырезать» (key=videoId)
- `PlayerPreview` — `…/clipper/components/PlayerPreview/` — плеер YouTube, блокирующий слой и своя полоса при режиме «только фрагмент», галочка режима, обзорная полоса интервала
- `RangeControls` — `…/clipper/components/RangeControls/` — начало/конец, быстрые длины, «Посмотреть»
- `TimeField` — `…/clipper/components/TimeField/` — поле таймкода, ↑/↓ шаг, захват времени из плеера
- `FormatPicker` — `…/clipper/components/FormatPicker/` — радио-сегменты 1080p/720p/480p/MP3 (`:has()`)
- `ClipResult` — `…/clipper/components/ClipResult/` — превью готового файла, «Скачать», «В редактор» (без перехода; отметка «Добавлено в медиатеку» + «Открыть»)
- `ProjectsScreen` — `src/features/editor/components/ProjectsScreen/` — список проектов, создание (название, формат), удаление
- `EditorScreen` — `…/editor/components/EditorScreen/` — загрузка проекта, раскладка редактора, автосохранение, хоткеи, drop файлов
- `MediaLibrary`, `DragGhost`, `MediaPreviewDialog` — `…/editor/components/MediaLibrary/` — медиатека: импорт, прогресс подготовки, «+», удаление, перетаскивание на таймлайн, просмотр в <dialog> по щелчку
- `Preview`, `TransformOverlay`, `Transport` — `…/editor/components/Preview/` — canvas превью (container units), рамка перемещения/масштаба, транспорт
- `Inspector` — `…/editor/components/Inspector/` — свойства проекта/клипа/текста/перехода
- `Timeline`, `TrackRow`, `TimelineClip`, `TimelineRuler`, `ClipThumbs`, `ClipWaveform` — `…/editor/components/Timeline/` — таймлайн: дорожки, клипы, обрезка, переходы, курсор, зум
- `ExportButton` — `…/editor/components/ExportDialog/` — окно экспорта на <dialog>: качество, прогресс, скачивание
- `Button`, `TextInput`, `Field`, `Panel`, `Spinner`, `Alert`, `Segmented`, `Slider` — `src/shared/ui/` — примитивы

## Хуки и модули

- `useVideoInfo`, `useCreateClip`, `useSendToEditor` — `features/clipper/api/clipper-api.ts` — запросы TanStack Query
- `useYoutubePlayer` — `features/clipper/model/use-youtube-player.ts` — IFrame API: время, seek, проигрывание интервала
- `useRangeLock` — `features/clipper/model/use-range-lock.ts` — держит плеер в [начало, конец] (опрос 100 мс), положение/play/seek для своей полосы
- `lockAction` — `features/clipper/lib/range-lock.ts` — чистое решение «вернуть на начало / пауза на конце» (+ тест)
- `useElapsed` — `features/clipper/model/use-elapsed.ts` — секундомер нарезки
- `checkRange` — `features/clipper/lib/range.ts` — валидация интервала
- `OUTPUT_OPTIONS`, `defaultOutput` — `features/clipper/lib/output-options.ts` — формат/качество
- `parseTime`, `formatTime`, `formatDuration`, `formatTimeForFilename` — `shared/lib/time.ts`
- `parseYoutubeUrl`, `canonicalYoutubeUrl` — `shared/lib/youtube-url.ts`
- контракты (zod) — `shared/api/{contract,media-contract,export-contract}.ts`; `requestJson`, `requestEmpty`, `jsonBody`, `ApiError` — `shared/api/http.ts`
- модель проекта (zod) — `shared/editor/project.ts`; `layoutMain`, `projectDuration`, `transitionEdges` — `shared/editor/layout.ts`
- `placeRect`, `textPixelSize` — `shared/editor/geometry.ts`; `visualAlpha`, `audioGain`, `audioFades` — `shared/editor/envelope.ts` (общие с сервером)
- `useMediaList`, `uploadMedia`, `useProjects`, `useProject`, `saveProject`, `useStartExport`, `useExportJob` — `features/editor/api/editor-api.ts`
- `applyDrop`, `trimClip`, `splitClip`, `deleteSide` (Q/W — удалить слева/справа), `deleteClip`, `normalize`, `quickAddTarget` — `features/editor/lib/timeline-ops.ts` — чистые операции (+ тесты)
- `snapSpan`, `snapPoints` — `features/editor/lib/snapping.ts`; `gestureKey` — `lib/gesture-key.ts`
- `useEditorStore` — `features/editor/model/editor-store.ts` — zustand: проект, история, выделение, курсор, зум, drag
- `beginDrag`, `registerLaneOrigin` — `features/editor/model/timeline-drag.ts` — drag-and-drop клипов и файлов
- `HEADER_WIDTH`, `createSmoothScroll`, `beginPan`, `startEdgeScroll`, `clampToLanes` — `features/editor/model/timeline-scroll.ts` — плавная прокрутка колесом, «рука», автопрокрутка у края
- `editorActions`, `useAutosave`, `useHotkeys`, `useMediaUploader`, `useWindowFileDrop` — `features/editor/model/`
- `PreviewEngine`, `Compositor`, `drawText`/`renderTextPng` — `features/editor/engine/` — превью и текст для экспорта

## Маршруты

- `/` — `CutterPage` (нарезка), `AppLayout`; `?url=<ссылка>` предзаполняет поле
- `/editor` — `ProjectsPage` (список проектов), `AppLayout`
- `/editor/:projectId` — `EditorPage` (редактор), `AppLayout`

## API (server/, Hono, :8787, прокси Vite `/api`)

- `GET /api/info?url=` — метаданные ролика (yt-dlp -J, кэш 10 мин)
- `POST /api/clips` — вырезать фрагмент `{url,start,end,format,quality}` → `Clip`
- `GET /api/clips/:id/file[?download=1]` — файл фрагмента, Range, inline/attachment
- `GET /api/media` — медиатека; `POST /api/media?name=` — загрузка потоком; `POST /api/media/from-clip` — фрагмент нарезки в медиатеку (на таймлайн не ставится)
- `GET /api/media/:id/{proxy|original|thumbs|waveform}` — файлы медиа (Range); `DELETE /api/media/:id[?force=1]` — удалить (409, если используется)
- `GET|POST /api/projects`, `GET|PUT|DELETE /api/projects/:id` — проекты (`data/projects/*.json`)
- `POST /api/exports` — экспорт (`{projectId, resolution, texts}`); `GET /api/exports/:id` — прогресс; `GET /api/exports/:id/file` — MP4

## Зависимости (ключевые)

- `react`/`react-dom` 19.3.1, `vite` 8.3.8, `tailwindcss` 4.3.5, `typescript` 6.0.3 — стек как в binance-trading-arena
- `@tanstack/react-query` 5.107.1 — запросы и мутации
- `zod` 4.6.7 — общий контракт фронт/сервер
- `lucide-react` 1.72.0, `class-variance-authority` 0.7.1, `clsx`, `tailwind-merge` — UI
- `hono` 4.13.23 + `@hono/node-server` 2.1.11 — сервер нарезки
- `youtube-dl-exec` 3.1.20 — ставит yt-dlp.exe; `ffmpeg-static` 5.3.0 — ffmpeg.exe
- `tsx` 4.23.15, `concurrently` 10.0.7 — запуск сервера и фронта одной командой
- `react-router` 7.18.5 — маршруты (как в binance-trading-arena); `zustand` 5.1.0 — стор редактора
- `@ffprobe-installer/ffprobe` 2.1.2 — ffprobe для медиатеки
- `@fontsource-variable/{montserrat,oswald,playfair-display,caveat}` 5.3.0 — шрифты текстовых клипов

## Дизайн-токены (`src/app/styles/index.css`)

- поверхности: `canvas` #0b0e11, `surface` #141618, `surface-raised` #1e2026, `line` #2b3139, `line-strong` #3a414b
- текст: `fg` #eaecef, `fg-muted` #848e9c, `on-brand` #fff
- акцент: `brand` #ff3355, `brand-strong` #e62147, `brand-soft` 12%; статусы `ok` #0ecb81, `ok-soft` 12%, `danger` #f6465d, `danger-soft`
- текст: `2xs` 11px, `control` 13px, `display` 28px; радиусы `field` 6px, `panel` 12px
- клипы таймлайна: `clip-video`, `clip-image`, `clip-audio`, `clip-wave`, `clip-text`, `clip-text-fg`, `transition` #ffb020, `snap` #ffd84d
- подложка: утилита `bg-backdrop` (сетка `--spacing-grid` 48px + свечение `--color-glow`); утилита `scrollbar-timeline` (scrollbar-color); анимации `animate-fade-in`, `animate-pop` (галочка), `animate-flash` (вспышка плашки)

## Соглашения

- слои `app → pages → features → shared`, без arbitrary values, css-first (container queries, `:has()`, `aria-*`)
- в файлах компонентов — только компоненты (react-refresh); константы — в `lib/`
- ref контейнера плеера создаёт вызывающий компонент (правило react-hooks/refs)
- `optimizeDeps.include` в vite.config — все фронтовые зависимости, иначе дубль React у lucide-react
- превью = экспорт: композиция в `engine/compositor.ts` и `server/render/build-graph.ts` меняется согласованно, формулы — в `shared/editor/`
- данные редактора — `data/` (в .gitignore); тесты сервера — `server/**/*.test.ts` (`// @vitest-environment node`)
