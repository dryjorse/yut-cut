import { Clapperboard, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { isApiError } from "@/shared/api";
import { ASPECT_LABELS, ASPECTS, type Aspect } from "@/shared/editor/project";
import { formatTime } from "@/shared/lib/time";
import {
  Alert,
  Button,
  Field,
  Panel,
  Segmented,
  Spinner,
  TextInput,
} from "@/shared/ui";
import {
  useCreateProject,
  useDeleteProject,
  useProjects,
} from "../../api/editor-api";
import { formatRelative } from "../../lib/format";

const ASPECT_BOX: Record<Aspect, string> = {
  "16:9": "16 / 9",
  "9:16": "9 / 16",
  "1:1": "1 / 1",
};

export function ProjectsScreen() {
  const projects = useProjects();
  const create = useCreateProject();
  const remove = useDeleteProject();
  const navigate = useNavigate();
  const [name, setName] = useState("Новый проект");
  const [aspect, setAspect] = useState<Aspect>("16:9");

  const submit = async () => {
    const project = await create.mutateAsync({
      name: name.trim() || "Новый проект",
      aspect,
    });
    await navigate(`/editor/${project.id}`);
  };

  return (
    <div className="min-h-full bg-backdrop">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-display font-bold tracking-tight">Редактор</h1>
          <p className="text-control text-fg-muted">
            Проекты сохраняются автоматически
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Panel className="flex flex-col gap-4 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Plus className="size-4 text-brand" aria-hidden />
              Новый проект
            </h2>
            <Field label="Название">
              {(control) => (
                <TextInput
                  {...control}
                  value={name}
                  maxLength={200}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void submit()}
                />
              )}
            </Field>
            <Segmented
              name="new-aspect"
              label="Формат кадра"
              value={aspect}
              options={ASPECTS.map((a) => ({
                value: a,
                label: a,
                title: ASPECT_LABELS[a],
              }))}
              onChange={setAspect}
            />
            <p className="-mt-2 text-2xs text-fg-muted">
              {ASPECT_LABELS[aspect]}
            </p>
            {create.isError && (
              <Alert>
                {isApiError(create.error)
                  ? create.error.message
                  : "Не удалось создать проект"}
              </Alert>
            )}
            <Button
              className="mt-auto"
              loading={create.isPending}
              onClick={() => void submit()}
            >
              Создать и открыть
            </Button>
          </Panel>

          {projects.isPending && (
            <Spinner className="m-auto size-6" label="Загружаю проекты" />
          )}
          {projects.data?.map((p) => (
            <Panel
              key={p.id}
              className="group/project relative flex flex-col overflow-hidden transition-colors hover:border-line-strong"
            >
              <Link
                to={`/editor/${p.id}`}
                className="flex flex-1 flex-col gap-3 p-4"
              >
                <div className="grid h-24 place-items-center rounded-field bg-canvas">
                  <div
                    className="grid h-16 place-items-center rounded-md border border-line-strong bg-surface-raised"
                    style={{ aspectRatio: ASPECT_BOX[p.aspect] }}
                  >
                    <Clapperboard
                      className="size-5 text-fg-muted"
                      aria-hidden
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">{p.name}</h2>
                  <p className="text-2xs text-fg-muted">
                    {p.aspect} · {formatTime(p.duration)} · клипов:{" "}
                    {p.clipCount} · {formatRelative(p.updatedAt)}
                  </p>
                </div>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="absolute end-2 top-2 bg-surface/80 opacity-0 group-hover/project:opacity-100 focus-visible:opacity-100"
                aria-label={`Удалить проект «${p.name}»`}
                onClick={() => {
                  if (
                    window.confirm(
                      `Удалить проект «${p.name}»? Файлы медиатеки останутся.`,
                    )
                  )
                    remove.mutate(p.id);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}
