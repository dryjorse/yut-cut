import { Clapperboard, Scissors } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { cn } from "@/shared/lib/cn";

const NAV = [
  { to: "/", label: "Нарезка", icon: Scissors, end: true },
  { to: "/editor", label: "Редактор", icon: Clapperboard, end: false },
] as const;

/** Шапка с вкладками; страница занимает всё остальное место. */
export function AppLayout() {
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-6 border-b border-line bg-surface px-4">
        <NavLink to="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-field bg-brand shadow-lg shadow-brand-soft">
            <Scissors className="size-4 text-on-brand" aria-hidden />
          </span>
          <span className="text-base font-bold tracking-tight">
            YT <span className="text-brand">Cutter</span>
          </span>
        </NavLink>
        <nav aria-label="Разделы" className="flex items-center gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex h-9 items-center gap-2 rounded-field px-3 text-control font-medium transition-colors",
                  isActive
                    ? "bg-surface-raised text-fg"
                    : "text-fg-muted hover:text-fg",
                )
              }
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
