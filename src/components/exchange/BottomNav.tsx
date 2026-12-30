import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, Boxes, CandlestickChart, Wallet } from "lucide-react";

const TABS = [
  { to: "/", label: "Markets", icon: BarChart3 },
  { to: "/trade/$id", label: "Trade", icon: CandlestickChart },
  { to: "/atlas", label: "3D", icon: Boxes },
  { to: "/portfolio", label: "Assets", icon: Wallet },
] as const;

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const last = typeof window !== "undefined" ? localStorage.getItem("vx:last-trade") ?? "bitcoin" : "bitcoin";
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/90 backdrop-blur-xl">
      <div className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? path === "/" : path.startsWith(to.replace("/$id", ""));
          return (
            <Link key={to} to={to} params={to === "/trade/$id" ? { id: last } : undefined as never}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}>
              <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
