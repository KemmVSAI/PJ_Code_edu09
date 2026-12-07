import "./global.css";
import "./lucian-app.css";

import { lazy, Suspense, type ReactElement } from "react";
import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { AuthProvider, useAuth } from "@/lib/auth";
import { I18nProvider, useTranslation } from "@/i18n";
import { ThemeProvider } from "@/lib/theme";
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/Login"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Register = lazy(() => import("./pages/Register"));
const ResearchChat = lazy(() => import("./pages/ResearchChat"));
const ReviewExport = lazy(() => import("./pages/ReviewExport"));

const queryClient = new QueryClient();

function PageLoading() {
  const { t } = useTranslation();
  return (
    <div
      className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground"
      role="status"
    >
      {t("common.loading")}
    </div>
  );
}

function Page({ children }: { children: ReactElement }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}

/** Guard: chưa đăng nhập → đá về /login (giữ `from` location để login xong quay về đúng trang). */
function RequireAuth({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div
          className="flex items-center gap-3 text-sm text-muted-foreground"
          role="status"
        >
          <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent motion-reduce:animate-none" />
          Đang kiểm tra phiên đăng nhập…
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

const App = () => (
  <ThemeProvider
    attribute="class"
    defaultTheme="system"
    enableSystem
    disableTransitionOnChange
  >
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                {/* Auth pages — không cần đăng nhập */}
                <Route element={<AuthLayout />}>
                  <Route
                    path="/login"
                    element={
                      <Page>
                        <Login />
                      </Page>
                    }
                  />
                  <Route
                    path="/register"
                    element={
                      <Page>
                        <Register />
                      </Page>
                    }
                  />
                  <Route
                    path="/forgot-password"
                    element={
                      <Page>
                        <ForgotPassword />
                      </Page>
                    }
                  />
                </Route>
                {/* App pages — bắt buộc đăng nhập */}
                <Route
                  element={
                    <RequireAuth>
                      <AppLayout />
                    </RequireAuth>
                  }
                >
                  <Route
                    path="/"
                    element={
                      <Page>
                        <Index />
                      </Page>
                    }
                  />
                  <Route
                    path="/research-chat"
                    element={
                      <Page>
                        <ResearchChat />
                      </Page>
                    }
                  />
                  <Route
                    path="/draft-editor"
                    element={<Navigate to="/review-export" replace />}
                  />
                  <Route
                    path="/review-export"
                    element={
                      <Page>
                        <ReviewExport />
                      </Page>
                    }
                  />
                </Route>
                <Route
                  path="*"
                  element={
                    <Page>
                      <NotFound />
                    </Page>
                  }
                />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </I18nProvider>
  </ThemeProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
