/**
 * Dashboard — nối backend thật. Bỏ mock data, giữ UI components với data từ API.
 */
import { CircleCheck, Clock, FileText, Layers, Plus, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { toast } from "sonner";

import { RecentProjects } from "@/components/dashboard/RecentProjects";
import {
  NewResearchSessionDialog,
  type NewResearchSessionValues,
} from "@/components/dashboard/NewResearchSessionDialog";
import { SessionsTable } from "@/components/dashboard/SessionsTable";
import { type StatItem, StatCards } from "@/components/dashboard/StatCards";
import { Button } from "@/components/ui/button";
import type { ResearchSession } from "@/lib/research-data";
import { useSessions } from "@/lib/use-api";

function getGreeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function Index() {
  const navigate = useNavigate();
  const { sessions, loading, error, refresh, createNew } = useSessions();
  const { searchQuery } = useOutletContext<{ searchQuery: string }>();
  const [dialogOpen, setDialogOpen] = useState(false);

  const now = new Date();
  const today = now.toLocaleDateString("en-US", {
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
        domain: "Academic",
        objective: `corpus v${s.corpus_version}`,
        papers: s.papers ?? 0,
        progress:
          s.papers && s.papers > 0
            ? Math.round(((s.corpus ?? 0) / s.papers) * 100)
            : 0,
        status: s.status,
      })),
    [filteredSessions],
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
      label: "Active sessions",
      value: activeSessions,
      icon: Layers,
      hint: `${sessions.length} total`,
    },
    {
      label: "Papers collected",
      value: papersCollected,
      icon: FileText,
      hint: "across all sessions",
    },
    {
      label: "Confirmed corpus",
      value: sessions.reduce((sum, s) => sum + (s.corpus ?? 0), 0),
      icon: CircleCheck,
      hint: "accepted papers",
    },
    {
      label: "Pending review",
      value: pendingReviews,
      icon: Clock,
      hint: "drafts awaiting approval",
    },
  ];

  const recentProjects = useMemo(
    () =>
      sessions.slice(0, 4).map((s) => ({
        id: s.id,
        name: s.topic,
        objective: `corpus v${s.corpus_version}`,
        description: `Working Set ${s.papers} · Corpus ${s.corpus}`,
        updatedAt: s.updated_at,
        papers: s.corpus ?? 0,
        collaborators: [],
      })),
    [sessions],
  );

  async function handleCreate(values: NewResearchSessionValues) {
    try {
      const created = await createNew(values.researchQuestion);
      toast.success("Research session created", {
        description: values.researchQuestion,
      });
      setDialogOpen(false);
      navigate(`/research-chat?session=${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create session");
    }
  }

  function handleDelete(id: string) {
    toast.info("Session delete is a Should-have (FR-SES-06) — not implemented in the MVP.");
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {getGreeting(now.getHours())} · {today}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Research Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Metadata and abstracts from OpenAlex — no full-text PDF processing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="size-4" /> Refresh
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" /> New session
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error} —{" "}
          <button onClick={() => void refresh()} className="underline">
            retry
          </button>
        </div>
      )}

      <StatCards stats={stats} />

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Research Sessions</h2>
        </div>
        {loading ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Loading sessions…
          </div>
        ) : tableSessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No sessions yet. Click “New session” and enter a Research Question to get
            point — the system only uses metadata and abstracts from OpenAlex.
          </div>
        ) : (
          <SessionsTable
            sessions={tableSessions}
            isFiltered={isFiltered}
            onDelete={handleDelete}
          />
        )}
      </section>

      {recentProjects.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Recent projects</h2>
          <RecentProjects projects={recentProjects} />
        </section>
      )}

      <NewResearchSessionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreate={handleCreate}
      />
    </div>
  );
}
