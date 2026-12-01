/**
 * Hooks nối frontendvip vào backend FastAPI thật — thay thế mock data.
 * Mỗi hook trả state + actions; lỗi hiển thị qua toast của caller.
 */
import { useCallback, useEffect, useState } from "react";

import {
  addPapers,
  approveDraft,
  createSession,
  deleteSession,
  exportDocx,
  generateDraft,
  getCorpus,
  getDraft,
  getScreeningResults,
  getSession,
  getSummaries,
  getWorkingSet,
  listSessions,
  screenPapers,
  submitReviewDecision,
  type Paper,
  type ScreeningItem,
  type SessionInfo,
  type SummaryInfo,
  type DraftInfo,
} from "./api";

/** Session shape dùng chung cho UI frontendvip — map từ SessionInfo API. */
export interface LiveSession {
  id: string;
  topic: string;
  papers: number;
  corpus: number;
  corpus_version: number;
  draft_status: string | null;
  status: "Draft" | "Collecting" | "Pending review" | "Completed";
  created_at: string;
  updated_at: string;
}

function mapSession(s: SessionInfo): LiveSession {
  // draft_status từ backend: "Draft" | "Pending Review" | "Approved" | "Stale"
  // (GET /sessions/{id}/draft). Chỉ Pending Review mới chờ duyệt — Approved không phải.
  const status: LiveSession["status"] =
    s.draft_status === "Pending Review"
      ? "Pending review"
      : s.draft_status === "Approved"
        ? "Completed"
        : (s.corpus_count ?? 0) > 0
          ? "Collecting"
          : "Draft";
  return {
    id: s.session_id,
    topic: s.research_question,
    papers: s.papers_count ?? 0,
    corpus: s.corpus_count ?? 0,
    corpus_version: s.corpus_version,
    draft_status: s.draft_status,
    status,
    created_at: s.created_at,
    updated_at: s.updated_at ?? s.created_at,
  };
}

export function useSessions() {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listSessions(50);
      setSessions(data.map(mapSession));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tải session");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createNew = useCallback(
    async (researchQuestion: string): Promise<LiveSession> => {
      const created = await createSession(researchQuestion);
      const live = mapSession(created);
      setSessions((prev) => [live, ...prev]);
      return live;
    },
    [],
  );

  const removeSession = useCallback(async (sessionId: string) => {
    await deleteSession(sessionId);
    setSessions((previous) =>
      previous.filter((session) => session.id !== sessionId),
    );
    try {
      localStorage.removeItem(`litreview.selected.${sessionId}`);
      localStorage.removeItem(`litreview.matrix.columns.${sessionId}`);
    } catch {
      // The API deletion succeeded even if browser storage is unavailable.
    }
  }, []);

  return { sessions, loading, error, refresh, createNew, removeSession };
}

export function useSessionDetail(sessionId: string | null) {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [workingSet, setWorkingSet] = useState<Paper[]>([]);
  const [screening, setScreening] = useState<ScreeningItem[]>([]);
  const [summaries, setSummaries] = useState<SummaryInfo[]>([]);
  const [corpus, setCorpus] = useState<Paper[]>([]);
  const [draft, setDraft] = useState<DraftInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const [
        detail,
        papers,
        screeningItems,
        summaryItems,
        corpusPapers,
        draftInfo,
      ] = await Promise.all([
        getSession(sessionId),
        getWorkingSet(sessionId),
        getScreeningResults(sessionId).catch(() => []),
        getSummaries(sessionId).catch(() => []),
        getCorpus(sessionId).catch(() => []),
        getDraft(sessionId).catch(() => null),
      ]);
      setSession(mapSession(detail));
      setWorkingSet(papers);
      setScreening(screeningItems);
      setSummaries(summaryItems);
      setCorpus(corpusPapers);
      setDraft(
        draftInfo && draftInfo.generation_status !== "no_draft"
          ? draftInfo
          : null,
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    session,
    workingSet,
    screening,
    summaries,
    corpus,
    draft,
    loading,
    refresh,
    setScreening,
    setSummaries,
    setDraft,
  };
}

export {
  approveDraft,
  exportDocx,
  generateDraft,
  screenPapers,
  submitReviewDecision,
};
