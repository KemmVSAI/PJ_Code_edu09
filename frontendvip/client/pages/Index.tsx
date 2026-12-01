/**
 * Dashboard — nối backend thật. Bỏ mock data, giữ UI components với data từ API.
 */
import {
  CircleCheck,
  Clock,
  FileText,
  Layers,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { Effect } from "@animate-ui/react/primitives/effects/effect";

import { RecentProjects } from "@/components/dashboard/RecentProjects";
import {
  NewResearchSessionDialog,
  type NewResearchSessionValues,
} from "@/components/dashboard/NewResearchSessionDialog";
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

function getGreetingKey(hour: number) {
  if (hour < 12) return "dashboard.greetingMorning";
  if (hour < 18) return "dashboard.greetingAfternoon";
  return "dashboard.greetingEvening";
}

export default function Index() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { sessions, loading, error, refresh, createNew, removeSession } =
    useSessions();
  const { searchQuery } = useOutletContext<{ searchQuery: string }>();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  async function handleCreate(values: NewResearchSessionValues) {
    try {
      const created = await createNew(values.researchQuestion);
      toast.success(t("dashboard.newSession"), {
        description: values.researchQuestion,
      });
      setDialogOpen(false);
      navigate(`/research-chat?session=${created.id}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("dashboard.failedCreate"),
      );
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
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t(getGreetingKey(now.getHours()))} · {today}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {t("dashboard.researchDashboard")}
          </h1>
          <Effect asChild fade slide={{ offset: 12 }} blur={{ initialBlur: 2 }}>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("dashboard.subtitle")}
            </p>
          </Effect>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="size-4" /> {t("common.refresh")}
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" /> {t("dashboard.newSession")}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive-soft-foreground">
          {error} —{" "}
          <button onClick={() => void refresh()} className="underline">
            {t("dashboard.retryAction")}
          </button>
        </div>
      )}

      <StatCards stats={stats} />

      <Effect asChild fade slide={{ offset: 16 }} inView>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {t("dashboard.researchSessions")}
            </h2>
          </div>
          {loading ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {t("dashboard.loadingSessions")}
            </div>
          ) : tableSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {t("dashboard.noSessions")}
            </div>
          ) : (
            <SessionsTable
              sessions={tableSessions}
              isFiltered={isFiltered}
              onDelete={setSessionToDelete}
            />
          )}
        </section>
      </Effect>

      {recentProjects.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">
            {t("dashboard.recentProjects")}
          </h2>
          <RecentProjects projects={recentProjects} />
        </section>
      )}

      <NewResearchSessionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreate={handleCreate}
      />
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
