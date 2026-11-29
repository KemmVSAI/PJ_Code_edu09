/**
 * Review tools hook — nối backend thật thay mock extraction.
 *
 * Nguồn dữ liệu (khớp src/api/routes.py):
 * - GET  /sessions/{id}/summaries                       → fields 5 trường + provenance
 * - GET  /sessions/{id}/rag                             → lịch sử RAG (citations)
 * - POST /rag                                           → hỏi đáp corpus (askEvidence)
 * - PATCH /sessions/{id}/papers/{pid}/summary           → sửa 1 trường (saveEdit)
 * - POST /summary                                       → tạo summary khi thiếu
 *
 * Approval từng trường là UI-only (PRD chỉ định HITL ở mức paper/draft).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  askRAG,
  authHeaders,
  editSummaryField,
  updateSummaryApproval,
  getSummaries,
  summarizePaper,
  type RAGCitation,
  type SummaryInfo,
} from "@/lib/api";
import type { Paper } from "@/lib/research-papers";

import {
  FIELD_LABEL_KEYS,
  MATRIX_FIELDS,
  isExtractionField,
  type ExtractionField,
} from "@/lib/research-extraction";

export interface MatrixColumn {
  id: string;
  label: string;
}

export type MatrixSort = { columnId: string; direction: "asc" | "desc" } | null;

export interface EvidenceTarget {
  paperId: string;
  columnId: string;
  mode: "view" | "edit";
}

export interface FieldView {
  value: string | null;
  extractedValue: string | null;
  passage: Passage | null;
  isEdited: boolean;
  isApproved: boolean;
  notMentioned: boolean;
  provenance: string | null;
}

export interface Passage {
  id: string;
  section: string;
  page: number;
  text: string;
}

export type RagState =
  | { status: "idle" }
  | { status: "loading"; question: string }
  | { status: "success"; question: string; result: EvidenceAnswer }
  | { status: "error"; question: string; message: string };

export interface EvidenceAnswer {
  content: string;
  citations: string[];
  sources: EvidenceSource[];
  sufficient: boolean;
  answerStatus: string;
}

export interface EvidenceSource {
  paper: Paper;
  passage: Passage;
}

/** Column label: i18n key cho field chuẩn, text raw cho custom column.
 *  Translate tại chỗ render (label có thể là key "fields.*" hoặc text tự do). */
export const columnLabel = (
  column: { id: string; label: string },
  t: (key: string, vars?: Record<string, string | number>) => string,
): string =>
  isExtractionField(column.id) ? t(FIELD_LABEL_KEYS[column.id]) : column.label;

const DEFAULT_COLUMNS: MatrixColumn[] = MATRIX_FIELDS.map((field) => ({
  id: field,
  label: FIELD_LABEL_KEYS[field],
}));

const cellKey = (paperId: string, columnId: string) =>
  `${paperId}::${columnId}`;

const RAG_ERROR_MESSAGE = "Something went wrong while answering. Try again.";

/** Map backend summary fields (5 trường PRD) → ExtractionField UI. */
const BACKEND_FIELD_TO_UI: Record<string, ExtractionField> = {
  "Research Objective": "objective",
  Methodology: "methodology",
  Dataset: "dataset",
  Results: "results",
  Limitations: "limitations",
};

const UI_TO_BACKEND_FIELD: Partial<Record<ExtractionField, string>> = {
  objective: "Research Objective",
  methodology: "Methodology",
  dataset: "Dataset",
  results: "Results",
  limitations: "Limitations",
};

export function useReviewTools(
  collectedPapers: Paper[],
  selectedPapers: Paper[],
  sessionId: string,
) {
  const [summaries, setSummaries] = useState<Record<string, SummaryInfo>>({});
  const [summariesLoading, setSummariesLoading] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [approvals, setApprovals] = useState<Record<string, boolean>>({});
  // Custom columns persist (audit 28/11 — fix #5): localStorage theo session —
  // reload mất cột tự tạo khiến người dùng phải tạo lại tay.
  const columnsKey = `litreview.matrix.columns.${sessionId}`;
  const [columns, setColumns] = useState<MatrixColumn[]>(() => {
    try {
      const saved = localStorage.getItem(
        `litreview.matrix.columns.${sessionId}`,
      ) as string | null;
      if (saved) return JSON.parse(saved) as MatrixColumn[];
    } catch {
      /* localStorage bị chặn — dùng default */
    }
    return DEFAULT_COLUMNS;
  });
  useEffect(() => {
    try {
      localStorage.setItem(columnsKey, JSON.stringify(columns));
    } catch {
      /* localStorage bị chặn — bỏ qua */
    }
  }, [columns, columnsKey]);

  // Đổi session → đọc lại columns của session đó (columnsKey đổi)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(columnsKey) as string | null;
      setColumns(saved ? (JSON.parse(saved) as MatrixColumn[]) : DEFAULT_COLUMNS);
    } catch {
      setColumns(DEFAULT_COLUMNS);
    }
  }, [columnsKey]);
  const [sort, setSort] = useState<MatrixSort>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<EvidenceTarget | null>(
    null,
  );
  const [summaryPaperId, setSummaryPaperId] = useState<string | null>(null);
  const [rag, setRag] = useState<RagState>({ status: "idle" });
  const [ragHistory, setRagHistory] = useState<EvidenceAnswer[]>([]);
  const [generatingSummary, setGeneratingSummary] = useState<string | null>(null);
  const ragRequest = useRef(0);

  // ── Load summaries + RAG history từ backend khi đổi session/papers ──
  const summaryIdsKey = collectedPapers.map((p) => p.id).join("|");

  // Session leak fix phần 2 (audit 29/11): đổi session → reset state thuộc
  // phiên cũ (rag loading/result, evidence đang mở, paper summary đang xem,
  // edits/approvals local). requestId guard chỉ chống kết quả về MUỘN —
  // không chống kết quả đã set TRƯỚC khi đổi session.
  useEffect(() => {
    setRag({ status: "idle" });
    setEvidenceTarget(null);
    setSummaryPaperId(null);
    setEdits({});
    setApprovals({});
    setRagHistory([]);
    setHistoryLoaded([]);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setSummariesLoading(true);
    getSummaries(sessionId)
      .then((items) => {
        if (cancelled) return;
        const map: Record<string, SummaryInfo> = {};
        for (const item of items) map[item.paper_id] = item;
        setSummaries(map);
        // Khôi phục approvals đã persist (fix #4) — MERGE vào state hiện tại thay
        // vì replace: user tick trong phiên (chưa kịp persist xong) không bị đè
        // khi add paper làm summaryIdsKey đổi (audit vòng 3).
        setApprovals((previous) => {
          const merged = { ...previous };
          for (const item of items) {
            for (const [backendField] of Object.entries(item.approvals ?? {})) {
              const uiField = BACKEND_FIELD_TO_UI[backendField];
              if (uiField) merged[cellKey(item.paper_id, uiField)] = true;
            }
          }
          return merged;
        });
      })
      .catch(() => {
        /* silent — các field sẽ hiển thị Not reported */
      })
      .finally(() => {
        if (!cancelled) setSummariesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, summaryIdsKey]);

  // ── RAG history (GET /sessions/{id}/rag) — phục hồi câu hỏi cũ (FR-SES-04) ──
  // Race fix (#2 audit 28/11): history load có thể về TRƯỚC collectedPapers
  // (ref rỗng) → citations map null và bị filter mất nguồn. Tách 2 pha: fetch
  // raw history trước, map sang sources CHỈ KHI papers đã load (summaryIdsKey
  // ổn định + summariesLoading false) — khi đó collectedPapersRef đã đầy.
  const [historyLoaded, setHistoryLoaded] = useState<
    {
      question: string;
      answer: string;
      answer_status: string;
      citations: RAGCitation[];
    }[]
  >([]);
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setHistoryLoaded([]);
    fetch(`${import.meta.env.VITE_API_URL ?? "http://localhost:8000"}/api/v1/sessions/${sessionId}/rag`, {
      headers: authHeaders(),
    })
      .then((resp) => (resp.ok ? resp.json() : []))
      .then((items) => {
        if (!cancelled) setHistoryLoaded(items);
      })
      .catch(() => {
        /* silent */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || historyLoaded.length === 0) return;
    if (summariesLoading) return; // papers chưa load xong — đợi
    const history: EvidenceAnswer[] = historyLoaded.map((item) => ({
      content: item.answer,
      citations: item.citations.map((c) => c.paper_id),
      sources: item.citations
        .map((c) => {
          const paper = collectedPapersRef.current.find(
            (p) => p.id === c.paper_id,
          );
          if (!paper) return null;
          return {
            paper,
            passage: {
              id: c.chunk_id,
              section:
                c.source_type === "abstract" ? "Abstract" : "Metadata",
              page: 0,
              text: c.snippet,
            },
          };
        })
        .filter((s): s is EvidenceSource => s !== null),
      sufficient: item.answer_status === "sufficient_evidence",
      answerStatus: item.answer_status,
    }));
    setRagHistory(history);
  }, [sessionId, historyLoaded, summaryIdsKey, summariesLoading]);

  const collectedPapersRef = useRef<Paper[]>(collectedPapers);
  collectedPapersRef.current = collectedPapers;

  const isLoading = summariesLoading;

  const summaryPaper =
    collectedPapers.find((paper) => paper.id === summaryPaperId) ??
    collectedPapers[0] ??
    null;

  /** Provenance của 1 trường — dùng làm "passage" nguồn (section + page 0). */
  const getFieldView = useCallback(
    (paperId: string, columnId: string): FieldView => {
      const summary = summaries[paperId];
      const backendName = isExtractionField(columnId)
        ? UI_TO_BACKEND_FIELD[columnId]
        : undefined;
      const field = summary && backendName ? summary.fields[backendName] : undefined;
      const key = cellKey(paperId, columnId);
      const isEdited = key in edits;
      const extractedValue =
        field && !field.not_mentioned ? (field.value || null) : null;

      const passage: Passage | null =
        field && field.value && !field.not_mentioned
          ? {
              id: `${paperId}-${columnId}`,
              section: `Provenance: ${field.provenance}`,
              page: 0,
              text: field.value,
            }
          : null;

      return {
        value: isEdited ? edits[key] || null : extractedValue,
        extractedValue,
        passage,
        isEdited,
        isApproved: Boolean(approvals[key]),
        notMentioned: Boolean(field?.not_mentioned),
        provenance: field?.provenance ?? null,
      };
    },
    [summaries, edits, approvals],
  );

  /** saveEdit → PATCH /sessions/{id}/papers/{pid}/summary (FR-SUMM-05). */
  const saveEdit = useCallback(
    (paperId: string, columnId: string, text: string) => {
      const key = cellKey(paperId, columnId);
      const trimmed = text.trim();
      const backendName = isExtractionField(columnId)
        ? UI_TO_BACKEND_FIELD[columnId]
        : undefined;

      setEdits((previous) => ({ ...previous, [key]: trimmed }));
      setApprovals((previous) => ({ ...previous, [key]: false }));

      if (!sessionId || !backendName) return;
      void editSummaryField(sessionId, paperId, backendName, trimmed)
        .then((updated) => {
          setSummaries((previous) => ({
            ...previous,
            [paperId]: { ...previous[paperId], ...updated, paper_id: paperId },
          }));
        })
        .catch(() => {
          /* giữ edit ở UI; lỗi sync hiển thị lần load sau */
        });
    },
    [sessionId],
  );

  const revertEdit = useCallback((paperId: string, columnId: string) => {
    const key = cellKey(paperId, columnId);
    setEdits((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setApprovals((previous) => ({ ...previous, [key]: false }));
  }, []);

  // Approval persist (fix #4 audit 28/11): tick Approve từng trường sync BE —
  // reload không mất tick. Chỉ persist cho trường map được sang backend field
  // (custom column local thì chỉ lưu state phiên).
  const toggleApproval = useCallback(
    (paperId: string, columnId: string) => {
      const key = cellKey(paperId, columnId);
      const next = !approvals[key];
      setApprovals((previous) => ({ ...previous, [key]: next }));
      const backendName = isExtractionField(columnId)
        ? UI_TO_BACKEND_FIELD[columnId]
        : undefined;
      if (!sessionId || !backendName) return;
      void updateSummaryApproval(sessionId, paperId, backendName, next).catch(() => {
        // BE fail → rollback tick (không để UI ảo)
        setApprovals((previous) => ({ ...previous, [key]: !next }));
      });
    },
    [approvals, sessionId],
  );

  const addColumn = useCallback((label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    setColumns((previous) => [
      ...previous,
      { id: `custom-${Date.now()}`, label: trimmed },
    ]);
  }, []);

  const restoreColumn = useCallback((field: ExtractionField) => {
    setColumns((previous) =>
      previous.some((column) => column.id === field)
        ? previous
        : [...previous, { id: field, label: FIELD_LABEL_KEYS[field] }],
    );
  }, []);

  const removeColumn = useCallback((columnId: string) => {
    setColumns((previous) =>
      previous.filter((column) => column.id !== columnId),
    );
    setSort((previous) => (previous?.columnId === columnId ? null : previous));
  }, []);

  const toggleSort = useCallback((columnId: string) => {
    setSort((previous) => {
      if (previous?.columnId !== columnId) {
        return { columnId, direction: "asc" };
      }
      if (previous.direction === "asc") {
        return { columnId, direction: "desc" };
      }
      return null;
    });
  }, []);

  /** Citação → Passage UI (để hiển thị nguồn dưới câu trả lời). */
  const citationToSource = useCallback(
    (citation: RAGCitation): EvidenceSource | null => {
      const paper = collectedPapers.find((p) => p.id === citation.paper_id);
      if (!paper) return null;
      return {
        paper,
        passage: {
          id: citation.chunk_id,
          section: citation.source_type === "abstract" ? "Abstract" : "Metadata",
          page: 0,
          text: citation.snippet,
        },
      };
    },
    [collectedPapers],
  );

  /** askEvidence → POST /rag trên corpus hiện hành (FR-RAG-*). */
  const askEvidence = useCallback(
    (question: string) => {
      const text = question.trim();
      if (!text || !sessionId) return;

      const requestId = ++ragRequest.current;
      setRag({ status: "loading", question: text });

      askRAG(sessionId, text)
        .then((result) => {
          if (requestId !== ragRequest.current) return;
          const sources = result.citations
            .map((c) => citationToSource(c))
            .filter((s): s is EvidenceSource => s !== null);
          setRag({
            status: "success",
            question: text,
            result: {
              content: result.answer,
              citations: result.citations.map((c) => c.paper_id),
              sources,
              sufficient: result.answer_status === "sufficient_evidence",
              answerStatus: result.answer_status,
            },
          });
        })
        .catch((error: unknown) => {
          if (requestId !== ragRequest.current) return;
          setRag({
            status: "error",
            question: text,
            message:
              error instanceof Error ? error.message : RAG_ERROR_MESSAGE,
          });
        });
    },
    [sessionId, citationToSource],
  );

  /** Tạo summary cho paper chưa có (gọi POST /summary — LLM thật). */
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const generateSummary = useCallback(
    async (paperId: string) => {
      if (!sessionId || summaries[paperId]) return;
      setGeneratingSummary(paperId);
      setSummaryError(null);
      try {
        const info = await summarizePaper(sessionId, paperId);
        setSummaries((previous) => ({ ...previous, [paperId]: info }));
        if (info.summary_status !== "completed") {
          setSummaryError(
            info.summary_error ||
              `Summary failed (${info.summary_status}) — check LLM quota and retry.`,
          );
        }
      } catch (err) {
        setSummaryError(
          err instanceof Error
            ? `Summary failed: ${err.message}`
            : "Summary failed — check LLM quota and retry.",
        );
      } finally {
        setGeneratingSummary(null);
      }
    },
    [sessionId, summaries],
  );

  return {
    isLoading,
    summaryPaper,
    setSummaryPaperId,
    getFieldView,
    saveEdit,
    revertEdit,
    toggleApproval,
    columns,
    addColumn,
    restoreColumn,
    removeColumn,
    sort,
    toggleSort,
    evidenceTarget,
    openEvidence: setEvidenceTarget,
    rag,
    askEvidence,
    ragHistory,
    generateSummary,
    isGeneratingSummary: generatingSummary,
    summaryError,
    summaries,
  };
}

export type ReviewTools = ReturnType<typeof useReviewTools>;
