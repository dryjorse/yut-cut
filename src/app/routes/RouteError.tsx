import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { buttonVariants } from "@/shared/ui";

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-display font-bold">
          {notFound ? "Страница не найдена" : "Что-то сломалось"}
        </h1>
        {!notFound && error instanceof Error && (
          <p className="max-w-md text-control text-fg-muted">{error.message}</p>
        )}
        <Link to="/" className={buttonVariants({ variant: "secondary" })}>
          На главную
        </Link>
      </div>
    </div>
  );
}
