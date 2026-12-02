import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  Scissors,
  Trash2,
} from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
  maxTransitionDuration,
  mainTrack,
  projectDuration,
  trackClips,
} from "@/shared/editor/layout";
import {
  ASPECT_LABELS,
  ASPECTS,
  DEFAULT_TRANSITION_DURATION,
  FONTS,
  frameSize,
  MIN_CLIP_DURATION,
  OVERLAY_TRANSFORM,
  TRANSITION_LABELS,
  TRANSITION_TYPES,
  type Clip,
  type FontId,
  type MediaClip,
  type TextClip,
  type TransitionType,
} from "@/shared/editor/project";
import { formatTime } from "@/shared/lib/time";
import { Button, Field, Segmented, Slider, TextInput } from "@/shared/ui";
import {
  mapClip,
  maxClipDuration,
  setClipDuration,
} from "../../lib/timeline-ops";
import { editorActions } from "../../model/actions";
import {
  getEditor,
  selectSelectedClip,
  useEditorStore,
} from "../../model/editor-store";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const sec = (v: number) => `${v.toFixed(1).replace(".", ",")} с`;
const DURATION_STEP = 0.1;
const DURATION_STEP_LARGE = 1;

const formatSeconds = (v: number) =>
  String(Math.round(v * 100) / 100).replace(".", ",");

function parseSeconds(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Правка выделенного клипа; key склеивает движение ползунка в одну запись истории. */
function updateClip(clipId: string, key: string, update: (clip: Clip) => Clip) {
  getEditor().commit((p) => mapClip(p, clipId, update), `${clipId}:${key}`);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-line px-4 py-4">
      <h3 className="text-2xs font-semibold tracking-wider text-fg-muted uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function Inspector() {
  const clip = useEditorStore(selectSelectedClip);
  return (
    <aside
      aria-label="Свойства"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto border-s border-line bg-surface"
    >
      {!clip ? (
        <ProjectPanel />
      ) : clip.type === "text" ? (
        <TextPanel clip={clip} />
      ) : (
        <MediaPanel clip={clip} />
      )}
    </aside>
  );
}

function ProjectPanel() {
  const project = useEditorStore((s) => s.project);
  if (!project) return null;
  const { width, height } = frameSize(project.aspect, 1080);
  return (
    <>
      <Section title="Проект">
        <Field label="Название">
          {(control) => (
            <TextInput
              {...control}
              value={project.name}
              maxLength={200}
              onChange={(e) => {
                const name = e.target.value;
                getEditor().commit(
                  (p) => ({ ...p, name: name || p.name }),
                  "project:name",
                );
              }}
            />
          )}
        </Field>
        <Segmented
          name="aspect"
          label="Формат кадра"
          value={project.aspect}
          options={ASPECTS.map((a) => ({
            value: a,
            label: a,
            title: ASPECT_LABELS[a],
          }))}
          onChange={(aspect) => getEditor().commit((p) => ({ ...p, aspect }))}
        />
        <p className="text-2xs text-fg-muted">
          {ASPECT_LABELS[project.aspect]} · экспорт {width}×{height} ·
          длительность {formatTime(projectDuration(project))}
        </p>
      </Section>
      <Section title="Подсказки">
        <ul className="flex flex-col gap-1.5 text-2xs text-fg-muted">
          <li>
            Перетащите файлы в окно или в медиатеку, оттуда — на таймлайн.
          </li>
          <li>Основная дорожка магнитная: клипы встают встык.</li>
          <li>
            Клип поверх другого уходит на новый слой — «картинка в картинке».
          </li>
          <li>
            Края клипа тянутся — обрезка. Ctrl+B — разрезать по курсору, Q / W —
            удалить слева / справа от курсора.
          </li>
          <li>
            «+» на стыке клипов — переход. Пробел — play, Ctrl+Z — отмена.
          </li>
          <li>
            Колесо — листать таймлайн, Ctrl+колесо — масштаб, Shift+колесо —
            дорожки. Пустое место или средняя кнопка — тянуть таймлайн.
          </li>
          <li>Щелчок по файлу в медиатеке — просмотр.</li>
        </ul>
      </Section>
    </>
  );
}

function ClipHeader({ clip, title }: { clip: Clip; title: string }) {
  // Резать можно, только если курсор внутри этого клипа.
  const canCut = useEditorStore(
    (s) =>
      s.playhead >= clip.start + MIN_CLIP_DURATION &&
      s.playhead <= clip.start + clip.duration - MIN_CLIP_DURATION,
  );
  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 py-4">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold" title={title}>
          {title}
        </h2>
        <p className="font-mono text-2xs text-fg-muted">
          {formatTime(clip.start)} → {formatTime(clip.start + clip.duration)} ·{" "}
          {formatTime(clip.duration)}
        </p>
      </div>
      <DurationField key={clip.id} clip={clip} />
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!canCut}
          onClick={() => editorActions.deleteSide("left")}
          title="Удалить часть клипа до курсора (Q)"
        >
          <ArrowLeftToLine className="size-3.5" aria-hidden />
          Удалить слева
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canCut}
          onClick={() => editorActions.deleteSide("right")}
          title="Удалить часть клипа после курсора (W)"
        >
          Удалить справа
          <ArrowRightToLine className="size-3.5" aria-hidden />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canCut}
          onClick={editorActions.split}
          title="Разрезать по курсору (Ctrl+B)"
        >
          <Scissors className="size-3.5" aria-hidden />
          Разрезать
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={editorActions.deleteSelected}
          title="Удалить клип целиком (Delete)"
        >
          <Trash2 className="size-3.5" aria-hidden />
          Удалить
        </Button>
      </div>
      {!canCut && (
        <p className="text-2xs text-fg-muted">
          Чтобы резать, поставьте курсор внутрь клипа.
        </p>
      )}
    </div>
  );
}

function DurationField({ clip }: { clip: Clip }) {
  const media = useEditorStore((s) =>
    clip.type === "media" ? s.media[clip.mediaId] : undefined,
  );
  const [draft, setDraft] = useState<string | null>(null);
  const max = maxClipDuration(clip, media);

  const apply = (seconds: number, key: string) =>
    getEditor().commit(
      (p) => setClipDuration(p, clip.id, seconds, media),
      `${clip.id}:${key}`,
    );

  const commitDraft = () => {
    if (draft === null) return;
    const value = parseSeconds(draft);
    setDraft(null);
    if (value !== null) apply(value, "duration");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      commitDraft();
      event.currentTarget.select();
    } else if (event.key === "Escape") {
      setDraft(null);
      event.currentTarget.blur();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const step = event.shiftKey ? DURATION_STEP_LARGE : DURATION_STEP;
      const sign = event.key === "ArrowUp" ? 1 : -1;
      setDraft(null);
      apply(clip.duration + sign * step, "duration-step");
    }
  };

  return (
    <Field
      label="Длительность клипа"
      hint={
        Number.isFinite(max)
          ? `Не больше ${formatSeconds(max)} с — столько осталось в исходнике`
          : "Можно растянуть на любую длину"
      }
    >
      {(control) => (
        <TextInput
          {...control}
          inputMode="decimal"
          autoComplete="off"
          value={draft ?? formatSeconds(clip.duration)}
          title="Enter — применить, ↑ / ↓ — шаг 0,1 с (с Shift — 1 с)"
          className="font-mono"
          endAdornment={
            <span className="pe-3 text-control text-fg-muted">с</span>
          }
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={onKeyDown}
        />
      )}
    </Field>
  );
}

function TransformSection({
  clip,
  withPresets,
}: {
  clip: Clip;
  withPresets: boolean;
}) {
  const t = clip.transform;
  const set = (key: string, patch: Partial<typeof t>) =>
    updateClip(clip.id, `transform:${key}`, (c) => ({
      ...c,
      transform: { ...c.transform, ...patch },
    }));
  return (
    <Section title="Положение и размер">
      {withPresets && (
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => set("preset", { x: 0.5, y: 0.5, scale: 1 })}
          >
            Вписать
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              set("preset", { ...OVERLAY_TRANSFORM, opacity: t.opacity })
            }
          >
            Картинка в картинке
          </Button>
        </div>
      )}
      <Slider
        label="По горизонтали"
        value={t.x}
        min={-0.5}
        max={1.5}
        step={0.005}
        format={pct}
        onChange={(x) => set("x", { x })}
      />
      <Slider
        label="По вертикали"
        value={t.y}
        min={-0.5}
        max={1.5}
        step={0.005}
        format={pct}
        onChange={(y) => set("y", { y })}
      />
      <Slider
        label="Масштаб"
        value={t.scale}
        min={0.05}
        max={4}
        step={0.01}
        format={pct}
        onChange={(scale) => set("scale", { scale })}
      />
      <Slider
        label="Непрозрачность"
        value={t.opacity}
        min={0}
        max={1}
        step={0.01}
        format={pct}
        onChange={(opacity) => set("opacity", { opacity })}
      />
    </Section>
  );
}

function VisualFadeSection({ clip }: { clip: Clip }) {
  const max = Math.max(0.1, Math.min(5, clip.duration / 2));
  return (
    <Section title="Появление картинки">
      <Slider
        label="Плавное появление"
        value={clip.fadeIn}
        min={0}
        max={max}
        step={0.05}
        format={sec}
        onChange={(fadeIn) =>
          updateClip(clip.id, "fadeIn", (c) => ({ ...c, fadeIn }))
        }
      />
      <Slider
        label="Плавное исчезновение"
        value={clip.fadeOut}
        min={0}
        max={max}
        step={0.05}
        format={sec}
        onChange={(fadeOut) =>
          updateClip(clip.id, "fadeOut", (c) => ({ ...c, fadeOut }))
        }
      />
    </Section>
  );
}

function AudioSection({ clip }: { clip: MediaClip }) {
  const max = Math.max(0.1, Math.min(10, clip.duration));
  const set = (key: string, patch: Partial<MediaClip>) =>
    updateClip(clip.id, key, (c) =>
      c.type === "media" ? { ...c, ...patch } : c,
    );
  return (
    <Section title="Звук">
      <Slider
        label="Громкость"
        value={clip.volume}
        min={0}
        max={2}
        step={0.01}
        format={pct}
        onChange={(volume) => set("volume", { volume })}
      />
      <Slider
        label="Плавное появление"
        value={clip.audioFadeIn}
        min={0}
        max={max}
        step={0.1}
        format={sec}
        onChange={(audioFadeIn) => set("audioFadeIn", { audioFadeIn })}
      />
      <Slider
        label="Плавное затухание"
        value={clip.audioFadeOut}
        min={0}
        max={max}
        step={0.1}
        format={sec}
        onChange={(audioFadeOut) => set("audioFadeOut", { audioFadeOut })}
      />
    </Section>
  );
}

function TransitionSection({ clip }: { clip: MediaClip }) {
  const project = useEditorStore((s) => s.project);
  if (!project) return null;
  const main = mainTrack(project);
  if (clip.trackId !== main.id) return null;
  const ordered = trackClips(project, main.id);
  const index = ordered.findIndex((c) => c.id === clip.id);
  const prev = ordered[index - 1];
  if (!prev) return null;
  const max = maxTransitionDuration(prev, clip);
  const value = clip.transition?.type ?? "none";

  const setType = (type: TransitionType | "none") =>
    updateClip(clip.id, "transition:type", (c) =>
      c.type !== "media"
        ? c
        : {
            ...c,
            transition:
              type === "none"
                ? null
                : {
                    type,
                    duration: Math.min(
                      max,
                      c.transition?.duration ?? DEFAULT_TRANSITION_DURATION,
                    ),
                  },
          },
    );

  return (
    <Section title="Переход с предыдущего клипа">
      <Segmented
        name="transition"
        value={value}
        options={[
          { value: "none", label: "Нет" },
          ...TRANSITION_TYPES.map((type) => ({
            value: type,
            label: TRANSITION_LABELS[type],
          })),
        ]}
        onChange={setType}
      />
      {clip.transition && (
        <Slider
          label="Длительность"
          value={clip.transition.duration}
          min={0.1}
          max={Math.max(0.1, max)}
          step={0.05}
          format={sec}
          onChange={(duration) =>
            updateClip(clip.id, "transition:duration", (c) =>
              c.type === "media" && c.transition
                ? { ...c, transition: { ...c.transition, duration } }
                : c,
            )
          }
        />
      )}
    </Section>
  );
}

function MediaPanel({ clip }: { clip: MediaClip }) {
  const media = useEditorStore((s) => s.media[clip.mediaId]);
  const visual = clip.mediaKind !== "audio";
  const audible =
    clip.mediaKind === "audio" ||
    (clip.mediaKind === "video" && media?.hasAudio === true);
  const isOverlay = useEditorStore(
    (s) =>
      s.project?.tracks.find((t) => t.id === clip.trackId)?.kind === "overlay",
  );
  return (
    <>
      <ClipHeader clip={clip} title={media?.name ?? "Файл"} />
      <TransitionSection clip={clip} />
      {visual && <TransformSection clip={clip} withPresets={isOverlay} />}
      {visual && <VisualFadeSection clip={clip} />}
      {audible && <AudioSection clip={clip} />}
    </>
  );
}

function TextPanel({ clip }: { clip: TextClip }) {
  const style = clip.style;
  const set = (key: string, patch: Partial<TextClip["style"]>) =>
    updateClip(clip.id, `style:${key}`, (c) =>
      c.type === "text" ? { ...c, style: { ...c.style, ...patch } } : c,
    );

  return (
    <>
      <ClipHeader clip={clip} title="Текст" />
      <Section title="Текст">
        <Field label="Содержимое">
          {(control) => (
            <textarea
              {...control}
              rows={3}
              value={clip.text}
              onChange={(e) => {
                const text = e.target.value;
                updateClip(clip.id, "text", (c) =>
                  c.type === "text" ? { ...c, text } : c,
                );
              }}
              className="w-full resize-y rounded-field border border-line bg-canvas px-3 py-2 text-sm text-fg outline-none focus-visible:border-brand"
            />
          )}
        </Field>
        <Field label="Шрифт">
          {(control) => (
            <select
              {...control}
              value={style.font}
              onChange={(e) => {
                const font = FONTS.find((f) => f.id === e.target.value)?.id;
                if (font) set("font", { font: font satisfies FontId });
              }}
              className="h-9 w-full cursor-pointer rounded-field border border-line bg-canvas px-2 text-sm text-fg outline-none focus-visible:border-brand"
            >
              {FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Slider
          label="Размер"
          value={style.size}
          min={16}
          max={300}
          step={1}
          format={(v) => `${v}`}
          onChange={(size) => set("size", { size })}
        />
        <div className="flex items-end gap-3">
          <ColorField
            label="Цвет"
            value={style.color}
            onChange={(color) => set("color", { color })}
          />
          <label className="flex h-9 cursor-pointer items-center gap-2 text-control select-none">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={style.bold}
              onChange={(e) => set("bold", { bold: e.target.checked })}
            />
            Жирный
          </label>
        </div>
        <Segmented
          name="text-align"
          label="Выравнивание"
          value={style.align}
          options={[
            {
              value: "left",
              label: <AlignLeft className="size-3.5" aria-label="Влево" />,
            },
            {
              value: "center",
              label: (
                <AlignCenter className="size-3.5" aria-label="По центру" />
              ),
            },
            {
              value: "right",
              label: <AlignRight className="size-3.5" aria-label="Вправо" />,
            },
          ]}
          onChange={(align) => set("align", { align })}
        />
        <div className="flex items-end gap-3">
          <ColorField
            label="Обводка"
            value={style.strokeColor}
            onChange={(strokeColor) => set("strokeColor", { strokeColor })}
          />
          <Slider
            className="flex-1"
            label="Толщина обводки"
            value={style.strokeWidth}
            min={0}
            max={24}
            step={1}
            format={(v) => `${v}`}
            onChange={(strokeWidth) => set("strokeWidth", { strokeWidth })}
          />
        </div>
        <div className="flex items-end gap-3">
          <label className="flex h-9 cursor-pointer items-center gap-2 text-control select-none">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={style.background !== null}
              onChange={(e) =>
                set("background", {
                  background: e.target.checked ? "#000000b3" : null,
                })
              }
            />
            Подложка
          </label>
          {style.background !== null && (
            <ColorField
              label="Цвет подложки"
              value={style.background.slice(0, 7)}
              onChange={(c) => set("background", { background: `${c}b3` })}
            />
          )}
        </div>
      </Section>
      <TransformSection clip={clip} withPresets={false} />
      <VisualFadeSection clip={clip} />
    </>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-2xs text-fg-muted">
      {label}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-12 cursor-pointer rounded-field border border-line bg-canvas p-1"
      />
    </label>
  );
}
