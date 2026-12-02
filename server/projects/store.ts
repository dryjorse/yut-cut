import { randomUUID } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { layoutMain, projectDuration } from "../../src/shared/editor/layout.ts";
import {
  projectSchema,
  type CreateProjectRequest,
  type Project,
  type ProjectSummary,
} from "../../src/shared/editor/project.ts";
import { PROJECTS_DIR } from "../config.ts";
import { ClipError } from "../errors.ts";
import { isSafeId } from "../filename.ts";

const projectPath = (id: string) => join(PROJECTS_DIR, `${id}.json`);

const notFound = () =>
  new ClipError("project_not_found", "Проект не найден", 404);

export async function initProjects(): Promise<void> {
  await mkdir(PROJECTS_DIR, { recursive: true });
}

async function readProject(id: string): Promise<Project | null> {
  if (!isSafeId(id)) return null;
  try {
    const raw: unknown = JSON.parse(await readFile(projectPath(id), "utf8"));
    const parsed = projectSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function writeProject(project: Project): Promise<void> {
  const file = projectPath(project.id);
  await writeFile(`${file}.tmp`, JSON.stringify(project));
  await rename(`${file}.tmp`, file);
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const files = (await readdir(PROJECTS_DIR)).filter((f) =>
    f.endsWith(".json"),
  );
  const projects = await Promise.all(
    files.map((f) => readProject(f.slice(0, -5))),
  );
  return projects
    .filter((p): p is Project => p !== null)
    .map((p) => ({
      id: p.id,
      name: p.name,
      aspect: p.aspect,
      updatedAt: p.updatedAt,
      duration: projectDuration(p),
      clipCount: p.clips.length,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<Project> {
  const project = await readProject(id);
  if (!project) throw notFound();
  return project;
}

export async function createProject(
  request: CreateProjectRequest,
): Promise<Project> {
  const now = new Date().toISOString();
  const project: Project = {
    id: randomUUID(),
    name: request.name,
    aspect: request.aspect,
    createdAt: now,
    updatedAt: now,
    tracks: [{ id: randomUUID(), kind: "main", muted: false, hidden: false }],
    clips: [],
  };
  await writeProject(project);
  return project;
}

/** Сохранение целиком (автосохранение редактора). Раскладка основной дорожки — заново. */
export async function saveProject(
  id: string,
  project: Project,
): Promise<{ updatedAt: string }> {
  if (project.id !== id)
    throw new ClipError("invalid_request", "id проекта не совпадает", 400);
  if (!(await readProject(id))) throw notFound();
  const updatedAt = new Date().toISOString();
  await writeProject(layoutMain({ ...project, updatedAt }));
  return { updatedAt };
}

export async function deleteProject(id: string): Promise<void> {
  if (!isSafeId(id)) throw notFound();
  await rm(projectPath(id), { force: true });
}

/** Названия проектов, где используется медиафайл. */
export async function projectsUsingMedia(mediaId: string): Promise<string[]> {
  const files = (await readdir(PROJECTS_DIR)).filter((f) =>
    f.endsWith(".json"),
  );
  const projects = await Promise.all(
    files.map((f) => readProject(f.slice(0, -5))),
  );
  return projects
    .filter((p): p is Project => p !== null)
    .filter((p) =>
      p.clips.some((c) => c.type === "media" && c.mediaId === mediaId),
    )
    .map((p) => p.name);
}
