import { useEffect } from "react";
import type { Project } from "@/shared/editor/project";
import { saveProject } from "../api/editor-api";
import { getEditor, useEditorStore } from "./editor-store";

const DEBOUNCE_MS = 800;

/** Сохраняет проект на сервер через 0,8 с после последней правки. */
export function useAutosave() {
  useEffect(() => {
    let timer: number | null = null;
    let pending: Project | null = null;
    let saving = false;

    const flush = async () => {
      if (!pending || saving) return;
      const project = pending;
      pending = null;
      saving = true;
      getEditor().setSaveState("saving");
      try {
        await saveProject(project);
        getEditor().setSaveState(pending ? "saving" : "saved");
      } catch {
        getEditor().setSaveState("error");
        pending ??= project;
      } finally {
        saving = false;
        if (pending) timer = window.setTimeout(() => void flush(), DEBOUNCE_MS);
      }
    };

    const unsubscribe = useEditorStore.subscribe((state, prev) => {
      if (!state.project || !prev.project) return;
      if (
        state.project === prev.project ||
        state.project.id !== prev.project.id
      )
        return;
      pending = state.project;
      getEditor().setSaveState("saving");
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => void flush(), DEBOUNCE_MS);
    });

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending || saving) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (timer) window.clearTimeout(timer);
      // Уходим со страницы — дописываем последнюю правку.
      if (pending) void saveProject(pending).catch(() => {});
    };
  }, []);
}
