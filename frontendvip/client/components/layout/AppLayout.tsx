import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { AppHeader } from "./AppHeader";
import { AppSidebar } from "./AppSidebar";

export interface AppOutletContext {
  searchQuery: string;
}

const WORKSPACE_ROUTES = ["/research-chat", "/draft-editor", "/review-export"];

/** Mock-mode flag từ /health — banner amber khi backend đang dùng OpenAlex mock
 *  để kết quả search (W1000...) không bị nhầm là paper thật (task audit #3). */
function useOpenAlexMode(): "mock" | "live" | "unknown" {
  const [mode, setMode] = useState<"mock" | "live" | "unknown">("unknown");
  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL ?? "http://localhost:8000"}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { openalex_mode?: string } | null) => {
        if (d?.openalex_mode === "mock" || d?.openalex_mode === "live") setMode(d.openalex_mode);
      })
      .catch(() => {
        /* offline — banner ẩn, không giả định */
      });
  }, []);
  return mode;
}

export function AppLayout() {
  const { pathname } = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const isWorkspace = WORKSPACE_ROUTES.includes(pathname);
  const openalexMode = useOpenAlexMode();

  return (
    <div className="min-h-dvh bg-background">
      {openalexMode === "mock" && (
        <div
          role="status"
          className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-800"
        >
          ⚠ OpenAlex is running in MOCK MODE — search results are sample data (W1000…),
          not real papers. Disable by removing OPENALEX_MOCK when starting the backend.
        </div>
      )}
      {!isSidebarCollapsed && (
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
          <AppSidebar />
        </aside>
      )}

      <Sheet open={isMobileNavOpen} onOpenChange={setIsMobileNavOpen}>
        <SheetContent
          side="left"
          className="w-64 border-none p-0 text-sidebar-foreground sm:max-w-none"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <AppSidebar onNavigate={() => setIsMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className={cn(isSidebarCollapsed ? "lg:pl-0" : "lg:pl-64")}>
        <AppHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenNav={() => setIsMobileNavOpen(true)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((value) => !value)}
        />
        <main
          className={cn(
            isWorkspace
              ? "h-[calc(100dvh-4rem)] overflow-hidden"
              : "mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
          )}
        >
          <Outlet context={{ searchQuery } satisfies AppOutletContext} />
        </main>
      </div>
    </div>
  );
}
