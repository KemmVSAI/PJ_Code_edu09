import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeft,
  PanelLeftClose,
  Search,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/lib/auth";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

import { LanguageSwitcher } from "./LanguageSwitcher";
import { NAV_ITEMS } from "./navigation";
import { ThemeToggle } from "./ThemeToggle";

/** Mock duy nhất còn lại ở header — MVP PRD không có backend auth/notifications
 *  (docs/prd.md mục 2: chỉ Researcher/Reviewer roles, không user account). UI
 *  giữ placeholder NHƯNG có nhãn rõ: không tuyên bố đây là dữ liệu thật. */
const NOTIFICATIONS = [
  {
    id: 1,
    unread: true,
  },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

interface AppHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenNav: () => void;
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export function AppHeader({
  searchQuery,
  onSearchChange,
  onOpenNav,
  isSidebarCollapsed,
  onToggleSidebar,
}: AppHeaderProps) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const title =
    NAV_ITEMS.find((item) => item.to === pathname)
      ? t(
          NAV_ITEMS.find((item) => item.to === pathname)!.labelKey,
        )
      : t("nav.dashboardDefault");
  const unreadCount = NOTIFICATIONS.filter((item) => item.unread).length;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="-ml-2 lg:hidden"
        onClick={onOpenNav}
        aria-label={t("nav.openNavigation")}
      >
        <Menu className="size-5" />
      </Button>

      <Button
        variant="ghost"
        size="icon"
        className="hidden lg:inline-flex"
        onClick={onToggleSidebar}
        aria-label={
          isSidebarCollapsed ? t("nav.showSidebar") : t("nav.hideSidebar")
        }
        title={isSidebarCollapsed ? t("nav.showSidebar") : t("nav.hideSidebar")}
      >
        {isSidebarCollapsed ? (
          <PanelLeft className="size-5" />
        ) : (
          <PanelLeftClose className="size-5" />
        )}
      </Button>

      <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
        {title}
      </h1>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="relative hidden w-72 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("nav.searchSessions")}
            aria-label={t("nav.searchSessions")}
            className="pl-9"
          />
        </div>

        <ThemeToggle />
        <LanguageSwitcher />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="relative"
              aria-label={t("header.notificationsUnread", { count: unreadCount })}
            >
              <Bell className="size-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary ring-2 ring-background" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 overflow-hidden p-0">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm font-semibold">
                {t("header.notificationsTitle")}
              </span>
              <span className="text-xs font-medium text-primary">
                {t("header.notificationsNew", { count: unreadCount })}
              </span>
            </div>
            <DropdownMenuSeparator className="m-0" />
            <ul>
              {NOTIFICATIONS.map((item) => (
                <li
                  key={item.id}
                  className="flex gap-3 border-b border-border px-4 py-3 last:border-b-0"
                >
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      item.unread ? "bg-primary" : "bg-border",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm text-foreground">
                      {t("header.noNotifications")}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">—</p>
                  </div>
                </li>
              ))}
            </ul>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg p-1 pr-1 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:pr-2">
            <Avatar className="size-8">
              <AvatarFallback className="bg-navy text-xs font-semibold text-white">
                {user ? initialsOf(user.display_name) : "—"}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-left lg:block">
              <span className="block text-sm font-medium leading-tight text-foreground">
                {user?.display_name ?? t("header.userDemoName")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {user?.email ?? t("header.userRole")}
              </span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground lg:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-medium text-foreground">
                {user?.display_name ?? t("header.userDemoName")}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user?.email ?? t("header.userEmail")}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={async () => {
                await logout();
                navigate("/login", { replace: true });
              }}
            >
              <LogOut className="size-4" />
              {t("header.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
