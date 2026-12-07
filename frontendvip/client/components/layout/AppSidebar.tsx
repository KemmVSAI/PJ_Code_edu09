// Lucian UX/UI Prompt #417 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#417
import { NavLink, useLocation, useSearchParams } from "react-router-dom";

import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

import { Logo } from "./Logo";
import { NAV_ITEMS } from "./navigation";

interface AppSidebarProps {
  onNavigate?: () => void;
}

export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const { t } = useTranslation();
  // Giữ ?session= khi điều hướng giữa các trang workspace — không thì
  // sang Review & Export/Draft Editor sẽ mất session đang làm (audit 23/11).
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const session = searchParams.get("session");
  const activeIndex = NAV_ITEMS.findIndex((item) => item.to === pathname);

  return (
    <div className="ux u417 app-sidebar-surface flex h-full flex-col bg-sidebar px-4 py-6 text-sidebar-foreground">
      <Logo className="px-2 text-white" />

      <nav
        aria-label={t("nav.primary")}
        className="u417-nav mt-10 flex flex-col gap-1.5"
      >
        {activeIndex >= 0 && (
          <span
            className="u417-pl"
            style={{ transform: `translateY(${activeIndex * 50}px)` }}
            aria-hidden="true"
          />
        )}
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={session && to !== "/" ? `${to}?session=${session}` : to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "u417-it group relative z-10 flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                isActive
                  ? "text-white"
                  : "text-sidebar-foreground/75 hover:text-white",
              )
            }
          >
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />
            {t(labelKey)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
