import {
  ChevronDown,
  LogOut,
  Menu,
  PanelLeft,
  PanelLeftClose,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/lib/auth";
import { listSessions } from "@/lib/api";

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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    parts.length >= 2
      ? parts[0][0] + parts[parts.length - 1][0]
      : name.slice(0, 2)
  ).toUpperCase();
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
  const title = NAV_ITEMS.find((item) => item.to === pathname)
    ? t(NAV_ITEMS.find((item) => item.to === pathname)!.labelKey)
    : t("nav.dashboardDefault");

  // ── Search Session dropdown (yêu cầu cải thiện #2) ──
  // Click ô search → dropdown danh sách session (fetch khi mở). Enter → về
  // Dashboard lọc theo từ khóa (KHÔNG tự mở session đầu tiên). Trên mobile
  // (ô search ẩn md:) vẫn lọc qua outlet context như cũ.
  const [sessionQuery, setSessionQuery] = useState("");
  const [sessionOptions, setSessionOptions] = useState<
    { id: string; topic: string; status: string }[]
  >([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [sessionOpen, setSessionOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // Click ngoài → đóng dropdown (không dùng onBlur vì blur xảy ra trước click option)
  useEffect(() => {
    if (!sessionOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        setSessionOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [sessionOpen]);

  const loadSessions = useCallback(async () => {
    setSessionLoading(true);
    setSessionError("");
    try {
      const data = await listSessions(50);
      setSessionOptions(
        data.map((s) => ({
          id: s.session_id,
          topic: s.research_question,
          status: s.draft_status ?? "",
        })),
      );
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : "Lỗi tải session");
    } finally {
      setSessionLoading(false);
    }
  }, []);

  const filteredSessions = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    if (!q) return sessionOptions;
    return sessionOptions.filter(
      (s) =>
        s.topic.toLowerCase().includes(q) || s.id.toLowerCase().includes(q),
    );
  }, [sessionOptions, sessionQuery]);

  const handleSearchKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    // Enter = điều hướng Dashboard + lọc theo từ khóa — KHÔNG tự mở session đầu
    setSessionOpen(false);
    onSearchChange(sessionQuery);
    if (pathname !== "/") navigate("/");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 sm:px-6 lg:px-8">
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
        <div ref={searchWrapRef} className="relative hidden w-72 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="header-session-search"
            name="sessionSearch"
            type="search"
            value={sessionQuery}
            onChange={(event) => {
              setSessionQuery(event.target.value);
              onSearchChange(event.target.value);
            }}
            onFocus={() => {
              setSessionOpen(true);
              void loadSessions();
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={t("nav.searchSessions")}
            aria-label={t("nav.searchSessions")}
            className="pl-9"
          />
          {/* Dropdown session — mở khi focus, lọc theo từ khóa */}
          {sessionOpen && (
            <div
              role="listbox"
              aria-label={t("nav.searchSessions")}
              className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border border-border bg-card shadow-elevated"
            >
              {sessionLoading && (
                <p className="px-4 py-3 text-sm text-muted-foreground">
                  {t("dashboard.loadingSessions")}
                </p>
              )}
              {!sessionLoading && sessionError && (
                <p className="px-4 py-3 text-sm text-destructive">
                  {sessionError}
                </p>
              )}
              {!sessionLoading &&
                !sessionError &&
                filteredSessions.length === 0 && (
                  <p className="px-4 py-3 text-sm text-muted-foreground">
                    {sessionQuery.trim()
                      ? t("dashboard.noSearchResult")
                      : t("dashboard.noSessions")}
                  </p>
                )}
              {!sessionLoading &&
                filteredSessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected="false"
                    onClick={() => {
                      setSessionOpen(false);
                      navigate(`/research-chat?session=${s.id}`);
                    }}
                    className="flex w-full flex-col gap-0.5 border-b border-border px-4 py-2.5 text-left last:border-b-0 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                  >
                    <span className="line-clamp-1 text-sm font-medium text-foreground">
                      {s.topic || s.id}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {s.status} · {s.id.slice(0, 8)}…
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>

        <ThemeToggle />
        <LanguageSwitcher />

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
