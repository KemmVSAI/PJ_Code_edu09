import { NavLink, useSearchParams } from "react-router-dom";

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
  const session = searchParams.get("session");

  return (
    <div className="flex h-full flex-col bg-sidebar px-4 py-6 text-sidebar-foreground">
      <Logo className="px-2 text-white" />

      <nav aria-label={t("nav.primary")} className="mt-10 flex flex-col gap-1">
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={session && to !== "/" ? `${to}?session=${session}` : to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-white",
              )
            }
          >
            <Icon className="size-[18px] shrink-0" />
            {t(labelKey)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
