import { Hono } from "hono";
import {
  createProjectSchema,
  projectSchema,
} from "../../src/shared/editor/project.ts";
import { ClipError } from "../errors.ts";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  saveProject,
} from "../projects/store.ts";

export const projectRoutes = new Hono()
  .get("/", async (c) => c.json(await listProjects()))
  .post("/", async (c) => {
    const parsed = createProjectSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      throw new ClipError("invalid_request", "Укажите название и формат", 400);
    return c.json(await createProject(parsed.data), 201);
  })
  .get("/:id", async (c) => c.json(await getProject(c.req.param("id"))))
  .put("/:id", async (c) => {
    const parsed = projectSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) {
      throw new ClipError(
        "invalid_request",
        parsed.error.issues[0]?.message ?? "Неверный проект",
        400,
      );
    }
    return c.json(await saveProject(c.req.param("id"), parsed.data));
  })
  .delete("/:id", async (c) => {
    await deleteProject(c.req.param("id"));
    return c.body(null, 204);
  });
