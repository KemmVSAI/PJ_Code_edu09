/**
 * Dashboard — nối backend thật. Bỏ mock data, giữ UI components với data từ API.
 */
import {
  CircleCheck,
  Compass,
  Clock,
  FileText,
  Layers,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { toast } from "sonner";

import { GuidedTour } from "@/components/GuidedTour";
import { useAuth } from "@/lib/auth";
import { readTour, saveTour, type TourStep } from "@/lib/onboarding";
import { RecentProjects } from "@/components/dashboard/RecentProjects";
import { GradientBackground } from "@/components/GradientBackground";
import { Constellation } from "@/components/Constellation";
import { LucianEmptyState } from "@/components/dashboard/LucianEmptyState";
import { SessionsTable } from "@/components/dashboard/SessionsTable";
import { type StatItem, StatCards } from "@/components/dashboard/StatCards";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDate, useTranslation } from "@/i18n";
import type { ResearchSession } from "@/lib/research-data";
import { useSessions } from "@/lib/use-api";
import "./dashboard-motion.css";

function getGreetingKey(hour: number) {
  if (hour < 12) return "dashboard.greetingMorning";
  if (hour < 18) return "dashboard.greetingAfternoon";
  return "dashboard.greetingEvening";
}

export default function Index() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.user_id ?? "";
  const [tour, setTour] = useState(() => readTour(userId));
  function changeStep(step: TourStep | null) {
    saveTour(userId, step);
    setTour(step);
  }
  const { sessions, loading, error, refresh, createNew, removeSession } =
    useSessions();
  const { searchQuery } = useOutletContext<{ searchQuery: string }>();
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creating, setCreating] = useState(false);

  // Stale-dashboard fix (audit 28/11): SPA không unmount khi navigate — quay về
  // Dashboard từ ResearchChat sau khi add/screen/generate phải refetch, không
  // thì stat "Papers collected"/"Pending Review" sai đến khi F5.
  const location = useLocation();
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const now = new Date();
  const today = formatDate(now, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  // Ô "Search sessions" ở header giờ lọc thật (trước đây dead — audit 23/11)
  const query = searchQuery.trim().toLowerCase();
  const filteredSessions = query
    ? sessions.filter(
        (s) =>
          s.topic.toLowerCase().includes(query) ||
          s.id.toLowerCase().includes(query),
      )
    : sessions;

  const tableSessions: ResearchSession[] = useMemo(
    () =>
      filteredSessions.map((s) => ({
        id: s.id,
        topic: s.topic,
        domain: t("dashboard.academic"),
        objective: t("dashboard.corpusVersion", { version: s.corpus_version }),
        papers: s.papers ?? 0,
        progress:
          s.papers && s.papers > 0
            ? Math.round(((s.corpus ?? 0) / s.papers) * 100)
            : 0,
        status: s.status,
      })),
    [filteredSessions, t],
  );

  const isFiltered = Boolean(query);

  const papersCollected = sessions.reduce(
    (total, session) => total + (session.papers ?? 0),
    0,
  );
  const activeSessions = sessions.filter(
    (session) => session.status !== "Completed",
  ).length;
  const pendingReviews = sessions.filter(
    (session) => session.draft_status === "Pending Review",
  ).length;
  const stats: StatItem[] = [
    {
      label: t("dashboard.statActiveSessions"),
      value: activeSessions,
      icon: Layers,
      hint: t("dashboard.statActiveSessionsHint", { total: sessions.length }),
    },
    {
      label: t("dashboard.statPapersCollected"),
      value: papersCollected,
      icon: FileText,
      hint: t("dashboard.statPapersHint"),
    },
    {
      label: t("dashboard.statCorpus"),
      value: sessions.reduce((sum, s) => sum + (s.corpus ?? 0), 0),
      icon: CircleCheck,
      hint: t("dashboard.statCorpusHint"),
    },
    {
      label: t("dashboard.statPendingReview"),
      value: pendingReviews,
      icon: Clock,
      hint: t("dashboard.statPendingHint"),
    },
  ];

  const recentProjects = useMemo(
    () =>
      sessions.slice(0, 4).map((s) => ({
        id: s.id,
        name: s.topic,
        objective: t("dashboard.corpusVersion", { version: s.corpus_version }),
        description: t("dashboard.workingSetCorpus", {
          papers: s.papers ?? 0,
          corpus: s.corpus ?? 0,
        }),
        updatedAt: formatDate(s.updated_at, { day: "numeric", month: "short" }),
        papers: s.corpus ?? 0,
        collaborators: [],
      })),
    [sessions, t],
  );

  async function handleCreate(fromTour = false) {
    if (creating) return false; // Avoid duplicate requests from one click while creation is in progress.
    setCreating(true);
    try {
      const placeholder = t("sessionsTable.newSessionPlaceholderQuestion");
      const created = await createNew(placeholder);
      if (fromTour) saveTour(userId, 2, created.id);
      else toast.success(t("dashboard.newSession"));
      navigate(`/research-chat?session=${created.id}&new=1`);
      return true;
    } catch (err) {
      if (!fromTour)
        toast.error(
          err instanceof Error ? err.message : t("dashboard.failedCreate"),
        );
      return false;
    } finally {
      setCreating(false);
    }
  }

  async function confirmDelete() {
    if (!sessionToDelete || deleting) return;
    setDeleting(true);
    try {
      await removeSession(sessionToDelete);
      setSessionToDelete(null);
      toast.success(t("dashboard.deleteSuccess"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("dashboard.deleteFailed"),
      );
    } finally {
      setDeleting(false);
    }
  }

  const deleteTarget = sessions.find(
    (session) => session.id === sessionToDelete,
  );

  return (
    <div className="dashboard-page ux space-y-8 pb-10">
      <section
        className="dashboard-hero rounded-[24px] border border-border bg-card px-6 py-5 sm:px-8 sm:py-7 lg:px-10"
        aria-labelledby="dashboard-heading"
      >
        <GradientBackground className="dashboard-hero-gradient" />
        <Constellation className="hero-stars" />
        <div className="relative z-10 max-w-4xl py-2">
          <h1
            id="dashboard-heading"
            className="w-fit text-3xl font-bold leading-tight tracking-[-0.04em] text-foreground sm:text-4xl"
          >
            {t("dashboard.researchDashboard")}
          </h1>
          <p className="dashboard-hero-greeting mt-3 text-sm font-medium text-muted-foreground">
            {t(getGreetingKey(now.getHours()))} · {today}
          </p>
          <p className="dashboard-hero-description mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            {t("dashboard.heroDescription")}
          </p>
          <div className="dashboard-hero-actions mt-7 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              id="new-research-session"
              onClick={() => void handleCreate()}
              disabled={creating}
              className="dashboard-create-button min-h-11 rounded-xl border px-6 font-semibold"
            >
              <Plus className="size-4" /> {t("dashboard.newSession")}
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => void refresh()}
              className="min-h-11 rounded-xl bg-card px-5"
            >
              <RefreshCw className="size-4" /> {t("common.refresh")}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="min-h-11 rounded-xl px-4"
              disabled={creating}
              onClick={() => changeStep(0)}
            >
              <Compass className="size-4" /> {t("tour.replay")}
            </Button>
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            {t("dashboard.subtitle")}
          </p>
        </div>
      </section>
      {tour !== null && (
        <GuidedTour
          step={tour}
          onChange={changeStep}
          onCreate={() => handleCreate(true)}
        />
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive-soft-foreground">
          {error} —{" "}
          <button onClick={() => void refresh()} className="underline">
            {t("dashboard.retryAction")}
          </button>
        </div>
      )}

      <div className="dashboard-overview overflow-hidden rounded-[24px] border border-border bg-card shadow-card">
        <section aria-label={t("dashboard.researchDashboard")}>
          <StatCards stats={stats} />
        </section>

        <section aria-labelledby="sessions-heading">
          <h2 id="sessions-heading" className="mb-3 text-lg font-semibold">
            {t("dashboard.researchSessions")}
          </h2>
          {loading ? (
            <div className="dashboard-sessions-empty p-8 text-center text-sm text-muted-foreground">
              {t("dashboard.loadingSessions")}
            </div>
          ) : tableSessions.length === 0 ? (
            <div className="dashboard-sessions-empty flex flex-col items-center p-6 text-center sm:p-10">
              {isFiltered ? (
                <p className="text-sm text-muted-foreground">
                  {t("dashboard.noSearchResult")}
                </p>
              ) : (
                <>
                  <LucianEmptyState
                    title={t("dashboard.emptyTitle")}
                    doneTitle={t("dashboard.emptyDone")}
                    action={t("dashboard.newSession")}
                    onCreate={() => handleCreate()}
                  />
                  <p className="max-w-md text-sm leading-6 text-muted-foreground">
                    {t("dashboard.noSessions")}
                  </p>
                </>
              )}
            </div>
          ) : (
            <SessionsTable
              sessions={tableSessions}
              isFiltered={isFiltered}
              onDelete={setSessionToDelete}
            />
          )}
        </section>
      </div>

      {recentProjects.length > 0 && (
        <RecentProjects projects={recentProjects} />
      )}

      <AlertDialog
        open={sessionToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setSessionToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dashboard.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.deleteDescription", {
                topic: deleteTarget?.topic ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              {t("dashboard.deleteCancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting
                ? t("dashboard.deleting")
                : t("sessionsTable.deleteSession")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
