import { createBrowserRouter } from "react-router";
import { AppLayout } from "./layouts/AppLayout";
import { RouteError } from "./routes/RouteError";

/** Экраны грузятся лениво: код редактора не попадает в бандл нарезки. */
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <div className="h-dvh bg-canvas" />,
    children: [
      {
        index: true,
        lazy: () =>
          import("@/pages/CutterPage").then((m) => ({
            Component: m.CutterPage,
          })),
      },
      {
        path: "editor",
        lazy: () =>
          import("@/pages/ProjectsPage").then((m) => ({
            Component: m.ProjectsPage,
          })),
      },
      {
        path: "editor/:projectId",
        lazy: () =>
          import("@/pages/EditorPage").then((m) => ({
            Component: m.EditorPage,
          })),
      },
    ],
  },
]);
