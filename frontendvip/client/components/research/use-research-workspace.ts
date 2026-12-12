/**
 * Workspace hook — nối backend thật, thay PAPER_CATALOG mock.
 * Giữ nguyên interface `ResearchWorkspace` để các UI components chạy không đổi;
 * nguồn dữ liệu: API client (`./api` + `paper-adapter`).
 */
import { invalidYearRange } from "@/lib/research-papers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { translate } from "@/i18n";
import { API_BASE, authHeaders } from "@/lib/api";
import {
  addPapers,
  askRAG,
  chatAgent,
  chatAgentStream,
  getChatHistory,
  getScreeningResults,
  rankPapers,
  removePaperFromSession,
  screenPapers,
  searchPapers,
  updateSessionQuestion,
  type Paper as ApiPaper,
  type RankResponse,
  type ReviewDecisionResponse,
  type ScreeningItem,
} from "@/lib/api";
import { mapApiPaper } from "@/lib/paper-adapter";
import {
  EMPTY_SEARCH_FORM,
  type ChatMessage,
  type Paper,
  type PaperDecision,
  type SearchForm,
} from "@/lib/research-papers";
import { isConfirmedCorpusMember } from "./corpus-membership";
import {
  combineSearchHistory,
  EMPTY_SEARCH_STATE,
  readSearchHistory,
  searchStateForFilter,
  type SearchHistoryEntry,
  type SearchState,
} from "./search-history";

export type { SearchHistoryEntry, SearchState } from "./search-history";

export type WorkspaceView = "qa" | "search" | "screening" | "compare" | "gaps";
// "chat" + "evidence" đã GỘP thành tab "qa" (audit UI 01/12) — gỡ khỏi type
// để tsc chặn mọi setView("chat"/"evidence") gây màn hình trống (Tabs không có
// TabsContent khớp). Mode RAG/Assistant là local state của QaView.

const formatTime = (date: Date) =>
  date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

const EMPTY_WORKSPACE = EMPTY_SEARCH_STATE;

/**
 * useResearchWorkspaceLive — phiên bản nối backend.
 *
 * Khác bản mock:
 * - search gọi POST /search (OpenAlex thật/mock connector)
 * - collected papers lấy từ GET /sessions/{id}/papers
 * - decisions sync qua POST /screen/review
 * - chat gọi POST /chat (agent) + resume HITL
 */
export function useResearchWorkspace(
  sessionId: string,
  onTopicUpdated?: (topic: string) => void,
) {
  const onTopicUpdatedRef = useRef(onTopicUpdated);
  onTopicUpdatedRef.current = onTopicUpdated;
  // Quy trình PRD (flow diagram: RQ → Search → Screening → …): mở Research Chat
  // ở tab Academic Search trước — Assistant là bước hỏi đáp SAU khi có corpus.
  // (audit 29/11: trước đây mặc định "chat" — người dùng vào thẳng assistant
  // trong khi chưa có paper nào, ngược quy trình.)
  const [view, setView] = useState<WorkspaceView>("search");
  const [collectedPapers, setCollectedPapers] = useState<Paper[]>([]);
  // Selection persist (fix 30/11): user tick chọn paper cho RAG context là
  // quyết định — navigate đi rồi quay lại / F5 phải giữ nguyên, không mất.
  const selectedKey = `litreview.selected.${sessionId}`;
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(selectedKey);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [decisions, setDecisions] = useState<Record<string, PaperDecision>>({});
  const [activePaperId, setActivePaperId] = useState<string | null>(null);
  const pendingAdds = useRef(new Map<string, Promise<boolean>>());
  const pendingRemovals = useRef(new Set<string>());

  useEffect(() => {
    try {
      localStorage.setItem(selectedKey, JSON.stringify(selectedIds));
    } catch {
      /* localStorage bị chặn — bỏ qua */
    }
  }, [selectedIds, selectedKey]);

  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(() =>
    readSearchHistory(sessionId),
  );
  const [activeSearchId, setActiveSearchId] = useState<string | null>(
    searchHistory[0]?.id ?? null,
  );
  const [searchForm, setSearchForm] = useState<SearchForm>(
    searchHistory[0]?.form ?? EMPTY_SEARCH_FORM,
  );
  const [search, setSearch] = useState<SearchState>(
    searchHistory[0]?.state ?? EMPTY_WORKSPACE,
  );
  const searchRequestId = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(
        `litreview.searchHistory.${sessionId}`,
        JSON.stringify(searchHistory),
      );
    } catch {
      // Browser storage can be disabled or full; the current tab still works.
    }
  }, [searchHistory, sessionId]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isAnswering, setIsAnswering] = useState(false);
  const [screeningItems, setScreeningItems] = useState<ScreeningItem[]>([]);
  const screeningItemsRef = useRef<ScreeningItem[]>([]);
  screeningItemsRef.current = screeningItems;
  const [screeningPendingIds, setScreeningPendingIds] = useState<string[]>([]);
  const [screeningErrors, setScreeningErrors] = useState<
    Record<string, string>
  >({});
  const pendingScreenings = useRef(new Map<string, Promise<ScreeningItem>>());

  const screenByPaper = useMemo(() => {
    const map = new Map<string, (typeof screeningItems)[number]>();
    for (const item of screeningItems) map.set(item.paper_id, item);
    return map;
  }, [screeningItems]);

  // ── Paper Ranking state (tách biệt với screening — chỉ điểm + thứ tự) ──
  const [ranking, setRanking] = useState<RankResponse | null>(null);
  const [rankingStatus, setRankingStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [rankingError, setRankingError] = useState<string | null>(null);
  const [customWeights, setCustomWeights] = useState<
    Partial<Record<"semantic" | "keyword" | "methodology" | "recency", number>>
  >({});
  const rankingRequestId = useRef(0);
  const refreshRankingRef = useRef<(() => void) | null>(null);

  const refreshRanking = useCallback(
    async (weights?: typeof customWeights) => {
      if (!sessionId) return;
      const requestId = ++rankingRequestId.current;
      setRankingStatus("loading");
      setRankingError(null);
      try {
        const w = weights ?? customWeights;
        const hasCustom = Object.keys(w).length > 0;
        const resp = await rankPapers(
          sessionId,
          undefined,
          hasCustom ? w : undefined,
        );
        if (requestId !== rankingRequestId.current) return;
        setRanking(resp);
        setRankingStatus("success");
      } catch (err) {
        if (requestId !== rankingRequestId.current) return;
        setRankingError(
          err instanceof Error ? err.message : "Ranking thất bại",
        );
        setRankingStatus("error");
      }
    },
    [sessionId, customWeights],
  );

  // Rank cache theo (sessionId, count) — refreshSessionData gọi mỗi lần
  // reload/screening/add; chuyển tab về session đã load (count same) KHÔNG
  // cần POST /rank lại (deterministic — cùng papers cho cùng điểm). Tránh
  // cộng dồn bucket search khi user chuyển tab nhanh (feedback 02/12).
  const rankedKeyRef = useRef<string>("");

  refreshRankingRef.current = () => {
    const key = `${sessionId}:${collectedPapers.length}`;
    if (key === rankedKeyRef.current) return; // đã rank cho tập này
    rankedKeyRef.current = key;
    void refreshRanking();
  };

  const setWeights = useCallback(
    (
      next: Partial<
        Record<"semantic" | "keyword" | "methodology" | "recency", number>
      >,
    ) => {
      setCustomWeights(next);
      void refreshRanking(next);
    },
    [refreshRanking],
  );

  // Rank lại khi Working Set đổi (thêm/xoá paper) — 1 call, deterministic
  useEffect(() => {
    if (!sessionId) return;
    void refreshRanking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, collectedPapers.length]);

  // Refresh data KHÔNG đụng chat/view/decisions — dùng sau screening/addPapers
  // (bug vòng 3 audit 29/11: reloadSessionData sau screening làm MẤT CHAT
  // vì reload reset messages + getChatHistory đè).
  const refreshSessionData = useCallback(async (sid: string) => {
    try {
      const resp = await fetch(`${API_BASE}/api/v1/sessions/${sid}/papers`, {
        headers: authHeaders(),
      });
      if (!resp.ok) return;
      const papers = (await resp.json()) as ApiPaper[];
      if (sessionIdRef.current !== sid) return;
      // Dọn selection: bỏ ID không còn trong working set (paper bị remove)
      setSelectedIds((prev) => {
        const valid = new Set(papers.map((p) => p.paper_id));
        for (const id of pendingAdds.current.keys()) valid.add(id);
        const cleaned = prev.filter((pid) => valid.has(pid));
        return cleaned.length === prev.length ? prev : cleaned;
      });
      const fetchedScreening: ScreeningItem[] = await getScreeningResults(
        sid,
      ).catch(() => []);
      if (sessionIdRef.current !== sid) return;
      const screeningMap = new Map<string, ScreeningItem>(
        fetchedScreening.map((item) => [item.paper_id, item]),
      );
      const paperIds = new Set(papers.map((paper) => paper.paper_id));
      for (const item of screeningItemsRef.current) {
        if (
          paperIds.has(item.paper_id) &&
          item.classification_status === "completed" &&
          screeningMap.get(item.paper_id)?.classification_status !== "completed"
        ) {
          screeningMap.set(item.paper_id, item);
        }
      }
      const screening = [...screeningMap.values()];
      screeningItemsRef.current = screening;
      setScreeningItems(screening);
      collectedPapersRegistry.clear();
      const uiPapers = papers.map((p) => {
        const item = screening.find((s) => s.paper_id === p.paper_id);
        const ui = mapApiPaper(
          p,
          item
            ? {
                ai_classification: item.ai_classification,
                reason: item.reason,
                review_status: item.review_status,
              }
            : undefined,
        );
        collectedPapersRegistry.set(ui.id, ui);
        return ui;
      });
      setCollectedPapers((current) => {
        const returned = new Set(uiPapers.map((paper) => paper.id));
        const pending = current.filter(
          (paper) =>
            pendingAdds.current.has(paper.id) && !returned.has(paper.id),
        );
        return [...uiPapers, ...pending].filter(
          (paper) => !pendingRemovals.current.has(paper.id),
        );
      });
      // decisions rebuild từ BE (review_status) — KHÔNG merge với state cũ,
      // nhưng đây là refresh trong cùng session nên BE là nguồn chuẩn.
      setDecisions((current) => {
        const next: Record<string, PaperDecision> = {};
        for (const item of screening) {
          if (isConfirmedCorpusMember(item)) next[item.paper_id] = "include";
          else if (item.review_status === "Rejected")
            next[item.paper_id] = "exclude";
        }
        for (const id of Object.keys(current)) {
          if (pendingScreenings.current.has(`${sid}:${id}`)) {
            next[id] = current[id];
          }
        }
        return next;
      });
      void refreshRankingRef.current?.();
    } catch {
      /* silent — giữ state hiện tại */
    }
  }, []);

  // Load Working Set + screening khi ĐỔI SESSION — reset toàn bộ state phiên cũ
  // + restore chat log. KHÔNG gọi hàm này sau screening/addPapers (dùng
  // refreshSessionData) — nếu gọi thì chat vừa chat bị xóa.
  const reloadSessionData = useCallback(
    async (sid: string) => {
      // Session leak fix (audit 28/11): đổi session → reset state thuộc session cũ
      // (chat messages, view, paper đang xem, selections). Không reset thì chat của
      // session A hiện ở session B, PaperDetailsPanel lệch working set.
      setMessages([]);
      setIsAnswering(false);
      setDraft("");
      setView("search"); // session mới/quay lại — bắt đầu đúng quy trình từ Search
      setActivePaperId(null);
      // selectedIds: load từ localStorage theo session (persist fix 30/11) —
      // không reset trống nữa (trước đây "2 of 2 selected" → 0 sau navigate)
      try {
        const savedSel = localStorage.getItem(`litreview.selected.${sid}`);
        setSelectedIds(savedSel ? (JSON.parse(savedSel) as string[]) : []);
      } catch {
        setSelectedIds([]);
      }
      const savedSearches = readSearchHistory(sid);
      setSearchHistory(savedSearches);
      setActiveSearchId(savedSearches[0]?.id ?? null);
      setSearch(savedSearches[0]?.state ?? EMPTY_WORKSPACE);
      setSearchForm(savedSearches[0]?.form ?? EMPTY_SEARCH_FORM);
      // Chat persistence (audit 29/11): khôi phục hội thoại từ GET /chat/history —
      // navigate đi rồi quay lại / F5 không còn trắng tinh. Fail-silent (session
      // mới chưa có log → hội thoại trống là đúng).
      void getChatHistory(sid)
        .then((history) => {
          // Race guard (review PR #43): session đổi nhanh giữa lúc fetch —
          // history của session cũ không được set vào state session mới
          if (sessionIdRef.current !== sid) return;
          const restored: ChatMessage[] = history.map((m) => ({
            id: `saved-${m.message_id}`,
            role:
              m.role === "user" ? ("user" as const) : ("assistant" as const),
            content: m.content,
            citations: [],
            status:
              m.status === "hitl_interrupt"
                ? ("pending_approval" as const)
                : ("complete" as const),
          }));
          // K5 (audit 30/11): nếu message cuối là USER (không có assistant reply)
          // → agent có thể vẫn đang chạy BE hoặc bị gián đoạn. Hiện note để
          // user không đợi mòn mỏi một phản hồi sẽ không tự xuất hiện.
          if (
            restored.length > 0 &&
            restored[restored.length - 1].role === "user"
          ) {
            restored.push({
              id: `pending-note-${Date.now()}`,
              role: "assistant",
              content: translate("researchChat.pendingReplyNote"),
              citations: [],
              status: "complete",
            });
          }
          setMessages(restored);
        })
        .catch(() => {
          /* session mới chưa có log — hội thoại trống là đúng */
        });
      await refreshSessionData(sid);
    },
    [refreshSessionData],
  );

  useEffect(() => {
    sessionIdRef.current = sessionId;
    if (!sessionId) return;
    void reloadSessionData(sessionId);
  }, [sessionId, reloadSessionData]);

  const sessionIdRef = useRef(sessionId);

  /** One AI request per paper; adding and an immediate Include share the same promise. */
  const screenPaperOnce = useCallback((sid: string, id: string) => {
    const cached = screeningItemsRef.current.find(
      (item) =>
        item.paper_id === id && item.classification_status === "completed",
    );
    if (cached) return Promise.resolve(cached);
    const key = `${sid}:${id}`;
    const running = pendingScreenings.current.get(key);
    if (running) return running;

    setScreeningPendingIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
    setScreeningErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    const task = screenPapers(sid, [id])
      .then((response) => {
        const item = response.results.find((result) => result.paper_id === id);
        if (!item) throw new Error("AI screening returned no paper result");
        if (sessionIdRef.current === sid && !pendingRemovals.current.has(id)) {
          screeningItemsRef.current = [
            ...screeningItemsRef.current.filter(
              (result) => result.paper_id !== id,
            ),
            item,
          ];
          setScreeningItems(screeningItemsRef.current);
          setCollectedPapers((current) =>
            current.map((paper) =>
              paper.id === id
                ? {
                    ...paper,
                    aiClassification: item.ai_classification,
                    aiRationale: item.reason,
                  }
                : paper,
            ),
          );
        }
        if (item.classification_status !== "completed") {
          throw new Error(item.classification_error || "AI screening failed");
        }
        return item;
      })
      .catch((error: unknown) => {
        if (sessionIdRef.current === sid && !pendingRemovals.current.has(id)) {
          setScreeningErrors((current) => ({
            ...current,
            [id]:
              error instanceof Error ? error.message : "AI screening failed",
          }));
        }
        throw error;
      })
      .finally(() => {
        pendingScreenings.current.delete(key);
        if (sessionIdRef.current === sid) {
          setScreeningPendingIds((current) =>
            current.filter((paperId) => paperId !== id),
          );
        }
      });
    pendingScreenings.current.set(key, task);
    return task;
  }, []);

  const retryScreening = useCallback(
    (id: string) => {
      if (!sessionId) return;
      void screenPaperOnce(sessionId, id).catch(() => {});
    },
    [sessionId, screenPaperOnce],
  );

  const selectedPapers = useMemo(
    () => collectedPapers.filter((paper) => selectedIds.includes(paper.id)),
    [collectedPapers, selectedIds],
  );
  // Use persisted screening results, not optimistic Include clicks. Accepted
  // Not Relevant is not a Confirmed Corpus member and cannot be summarized.
  const corpusPapers = useMemo(
    () =>
      collectedPapers.filter((paper) => {
        const item = screenByPaper.get(paper.id);
        return item && isConfirmedCorpusMember(item);
      }),
    [collectedPapers, screenByPaper],
  );
  // activePaper: ưu tiên working set; fallback registry (search results đã
  // populate — fix View Details, audit 29/11). Panel tự xử lý inSession.
  const activePaper = activePaperId
    ? (collectedPapers.find((p) => p.id === activePaperId) ??
      search.results.find((paper) => paper.id === activePaperId) ??
      collectedPapersRegistry.get(activePaperId) ??
      null)
    : null;

  const selectPaper = useCallback((id: string) => setActivePaperId(id), []);

  const removeFromSession = useCallback(
    (id: string) => {
      if (pendingRemovals.current.has(id)) return;
      pendingRemovals.current.add(id);
      const removedPaper = collectedPapers.find((paper) => paper.id === id);
      const wasSelected = selectedIds.includes(id);
      setCollectedPapers((current) =>
        current.filter((paper) => paper.id !== id),
      );
      setSelectedIds((current) => current.filter((paperId) => paperId !== id));

      void (async () => {
        try {
          const addSucceeded = await pendingAdds.current.get(id);
          if (addSucceeded === false) return;
          await removePaperFromSession(sessionId, id);
          collectedPapersRegistry.delete(id);
          setActivePaperId((current) => (current === id ? null : current));
          setScreeningItems((current) =>
            current.filter((item) => item.paper_id !== id),
          );
          setDecisions((current) => {
            const next = { ...current };
            delete next[id];
            return next;
          });
          await refreshSessionData(sessionId);
        } catch (error) {
          if (removedPaper) {
            setCollectedPapers((current) =>
              current.some((paper) => paper.id === id)
                ? current
                : [...current, removedPaper],
            );
          }
          if (wasSelected)
            setSelectedIds((current) =>
              current.includes(id) ? current : [...current, id],
            );
          toast.error(translate("toolsPanel.removeFailed"));
          console.error("Remove from session failed:", error);
        } finally {
          pendingRemovals.current.delete(id);
        }
      })();
    },
    [collectedPapers, selectedIds, sessionId, refreshSessionData],
  );

  const toggleCollected = useCallback(
    (id: string) => {
      // BẤT ĐỒNG BỘ: phải gọi POST /sessions/papers — trước đây chỉ đổi state
      // local nên backend working set rỗng, nhãn "In session" là trạng thái ảo
      // (BUG-A, user report 22/11).
      const alreadyIn = collectedPapers.some((p) => p.id === id);
      if (alreadyIn) {
        removeFromSession(id);
        return;
      }

      // Add path: cần paper đầy đủ — từ search results (đã mapApiPaper) hoặc
      // từ registry (paper session đã load)
      const apiPaper =
        search.results.find((p) => p.id === id) ??
        collectedPapersRegistry.get(id) ??
        null;
      if (!apiPaper) {
        console.warn("toggleCollected: không tìm thấy paper", id);
        return;
      }

      // Optimistic update
      setCollectedPapers((prev) =>
        prev.some((p) => p.id === id) ? prev : [...prev, apiPaper],
      );
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

      const addRequest = addPapers(sessionId, [id])
        .then(async () => {
          if (sessionIdRef.current !== sessionId) return false;
          await refreshSessionData(sessionId);
          if (!pendingRemovals.current.has(id)) {
            void screenPaperOnce(sessionId, id).catch(() => {});
          }
          return true;
        })
        .catch((err: unknown) => {
          console.error("Add to session failed:", err);
          // Rollback optimistic update — không để UI ảo
          setCollectedPapers((prev) => prev.filter((p) => p.id !== id));
          setSelectedIds((prev) => prev.filter((item) => item !== id));
          return false;
        });
      pendingAdds.current.set(id, addRequest);
      void addRequest.finally(() => pendingAdds.current.delete(id));
    },
    [
      sessionId,
      search.results,
      collectedPapers,
      removeFromSession,
      refreshSessionData,
      screenPaperOnce,
    ],
  );

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  /** Apply decision lên BE (chỉ gọi khi paper đã screened) — rollback + toast.
   *  Race guard (audit vòng 6): auto-screen chạy async — user đổi ý giữa chừng
   *  (Include → Reject) thì khi screen xong, decision định apply phải khớp
   *  decisions HIỆN TẠI, không thì ghi đè quyết định mới của user. */
  const applyDecision = useCallback(
    (id: string, decision: PaperDecision) => {
      setDecisions((current) => {
        // Đọc state mới nhất — mismatch → user đã đổi ý, bỏ áp decision cũ
        if (current[id] !== decision) return current;
        const backendDecision =
          decision === "include"
            ? "accept"
            : decision === "exclude"
              ? "reject"
              : null;
        if (!backendDecision) return current;
        void submitReviewDecisionSafe(
          sessionId,
          id,
          backendDecision,
          (response) => {
            setScreeningItems((prev) =>
              prev.map((item) =>
                item.paper_id === id
                  ? {
                      ...item,
                      review_status: response.review_status,
                      final_classification: response.final_classification,
                    }
                  : item,
              ),
            );
            if (decision === "include" && !response.in_corpus) {
              setDecisions((previous) => {
                const next = { ...previous };
                delete next[id];
                return next;
              });
              toast.error(translate("screening.notInCorpus"));
            }
          },
        ).then(({ ok, error }) => {
          if (!ok) {
            // Rollback LUÔN khi BE từ chối (fix 30/11): giữ decision khiến list
            // Summary hiện paper mà BE không công nhận corpus → Generate 404
            // ("Paper not in Confirmed Corpus"). Toast giải thích rõ lý do.
            setDecisions((previous) => {
              const next = { ...previous };
              delete next[id];
              return next;
            });
            import("sonner").then(({ toast }) => {
              if (error?.includes("Insufficient Evidence")) {
                toast.error(
                  "Bài không đủ căn cứ để Include (Insufficient Evidence) — dùng Override với final classification nếu bạn vẫn muốn đưa vào corpus",
                );
              } else {
                toast.error(error ?? "Review decision failed");
              }
            });
          }
        });
        return current;
      });
    },
    [sessionId],
  );

  /** setDecision → sync POST /screen/review về backend (FR-SCRN-04).
   *  Auto-screen (fix audit 30/11): paper chưa screen → TỰ ĐỘNG screen
   *  trước rồi apply decision — đúng kỳ vọng user (bấm Include là muốn
   *  paper vào corpus, không quan tâm đã screen chưa). */
  const setDecision = useCallback(
    (id: string, decision: PaperDecision) => {
      setDecisions((previous) => {
        const next = { ...previous };
        if (next[id] === decision) {
          delete next[id];
        } else {
          next[id] = decision;
        }
        return next;
      });
      if (!sessionId) return;
      const backendDecision =
        decision === "include"
          ? "accept"
          : decision === "exclude"
            ? "reject"
            : null;
      if (!backendDecision) return; // "maybe" → không có endpoint tương ứng, giữ UI-only

      const screened = screeningItemsRef.current.some(
        (item) =>
          item.paper_id === id && item.classification_status === "completed",
      );
      if (!screened) {
        void (async () => {
          const added = await pendingAdds.current.get(id);
          if (added === false) throw new Error("Add to session failed");
          return screenPaperOnce(sessionId, id);
        })()
          .then(() => {
            if (sessionIdRef.current !== sessionId) return;
            applyDecision(id, decision);
          })
          .catch(() => {
            setDecisions((previous) => {
              if (previous[id] !== decision) return previous;
              const next = { ...previous };
              delete next[id];
              return next;
            });
          });
        return;
      }

      applyDecision(id, decision);
    },
    [sessionId, screenPaperOnce, applyDecision],
  );

  /** runSearch → POST /search (OpenAlex) — kết quả map sang UiPaper.
   *  maxResults do UI chọn (feedback 01/12: trước đây hardcode 10; BE schema
   *  cho 1–50, PRD scope 50 paper/session). */
  const runSearch = useCallback(
    (form: SearchForm, maxResults = 10) => {
      // Query rỗng → BE 422 (min_length=1) + toast xấu — chặn trước, giữ
      // trạng thái hiện tại (audit 01/12: nút Search không disabled khi trống).
      if (!form.query.trim() || invalidYearRange(form)) return;
      const requestId = ++searchRequestId.current;
      setSearchForm(form);
      setActiveSearchId("pending");
      setView("search");
      setSearch((previous) => ({
        ...previous,
        status: "loading",
        error: null,
      }));

      const effectiveQuery =
        form.domain !== "all" ? `${form.query} ${form.domain}` : form.query;

      // Sync research_question ← query (feedback 01/12): query user chạy search
      // phải thành topic của session, không thì Dashboard/Assistant vẫn hiện
      // placeholder. Fire-and-forget — search không đợi PATCH; lỗi chỉ log
      // (sync lại được ở lần search sau, không mất dữ liệu).
      const queryToSync = form.query.trim();
      if (queryToSync) {
        void updateSessionQuestion(sessionId, queryToSync)
          .then(() => {
            onTopicUpdatedRef.current?.(queryToSync);
          })
          .catch((err: unknown) => {
            console.warn("Sync session question failed (non-blocking):", err);
          });
      }

      searchPapers(sessionId, effectiveQuery, maxResults, {
        yearFrom: form.yearFrom,
        yearTo: form.yearTo,
        author: form.author,
      })
        .then((resp) => {
          if (requestId !== searchRequestId.current) return;
          if (resp.error) {
            setSearch({
              status: "error",
              results: [],
              ranForm: form,
              error: resp.error,
            });
            return;
          }
          const nextSearch: SearchState = {
            status: "success",
            results: resp.results.map((p) => mapApiPaper(p)),
            ranForm: form,
            error: null,
            interpretedQuery: resp.interpreted_query ?? "",
            variations: resp.query_variations,
            dateSortApplied: Boolean(resp.date_sort_applied),
            termSuggestions: resp.term_suggestions ?? [],
          };
          setSearch(nextSearch);
          // Populate registry với search results (fix View Details, audit
          // 29/11): trước đây registry chỉ có working set → View Details trên
          // paper chưa Add to session → activePaper null → panel trống.
          for (const p of resp.results) {
            collectedPapersRegistry.set(p.paper_id, mapApiPaper(p));
          }
          const historyId = crypto.randomUUID();
          setSearchHistory((previous) => [
            {
              id: historyId,
              form,
              resultCount: nextSearch.results.length,
              ranAt: formatTime(new Date()),
              state: nextSearch,
            },
            ...previous.filter(
              (entry) =>
                entry.form.query.trim().toLocaleLowerCase() !==
                form.query.trim().toLocaleLowerCase(),
            ),
          ]);
          setActiveSearchId(historyId);
        })
        .catch((error: unknown) => {
          if (requestId !== searchRequestId.current) return;
          setSearch({
            status: "error",
            results: [],
            ranForm: form,
            error:
              error instanceof Error
                ? error.message
                : "Search thất bại. Thử lại sau.",
          });
        });
    },
    [sessionId],
  );

  const selectSearchHistory = useCallback(
    (id: string | null) => {
      searchRequestId.current += 1;
      if (id === null) {
        setActiveSearchId(null);
        setSearch(searchStateForFilter(searchHistory, null));
        setSearchForm(EMPTY_SEARCH_FORM);
        return;
      }
      const entry = searchHistory.find((item) => item.id === id);
      if (!entry) return;
      setActiveSearchId(id);
      setSearch(searchStateForFilter(searchHistory, id));
      setSearchForm(entry.form);
    },
    [searchHistory],
  );

  const removeSearchHistory = useCallback(
    (id: string) => {
      const remaining = searchHistory.filter((entry) => entry.id !== id);
      setSearchHistory(remaining);
      if (activeSearchId === id || activeSearchId === null) {
        setActiveSearchId(null);
        setSearch(combineSearchHistory(remaining));
        if (activeSearchId === id) setSearchForm(EMPTY_SEARCH_FORM);
      }
    },
    [activeSearchId, searchHistory],
  );

  const clearSearchHistory = useCallback(() => {
    searchRequestId.current += 1;
    setSearchHistory([]);
    setActiveSearchId(null);
    setSearch(EMPTY_WORKSPACE);
    setSearchForm(EMPTY_SEARCH_FORM);
  }, []);

  /** Chat qua agent thật — HITL resume khi agent interrupt. */
  const requestAnswer = useCallback(
    (assistantId: string, question: string) => {
      const quotedTitle = question
        .match(/[“"]([^”"]{12,})[”"]/u)?.[1]
        ?.toLocaleLowerCase();
      const mentionedPaper = quotedTitle
        ? collectedPapers.find(
            (paper) => paper.title.toLocaleLowerCase() === quotedTitle,
          )
        : undefined;
      if (
        mentionedPaper &&
        !corpusPapers.some((paper) => paper.id === mentionedPaper.id)
      ) {
        setMessages((previous) =>
          previous.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  status: "complete",
                  content: `Bài “${mentionedPaper.title}” đang chưa được chấp nhận vào tập bài. Trợ lý chỉ dùng bằng chứng từ các bài đã chấp nhận, nên chưa thể xác nhận thông tin về bài này. Hãy duyệt bài ở bước Sàng lọc nếu muốn hỏi đáp dựa trên abstract của bài.`,
                  citations: [],
                }
              : message,
          ),
        );
        setIsAnswering(false);
        return;
      }
      setIsAnswering(true);
      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId
            ? { ...message, status: "loading", content: "", citations: [] }
            : message,
        ),
      );

      chatAgentStream(
        question,
        sessionId,
        // Streaming progress (feedback 03/12): label từ BE node — "AI đang đọc
        // corpus..." hiện trong bubble loading thay spinner tĩnh
        (label) => {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === assistantId
                ? { ...message, progressLabel: label }
                : message,
            ),
          );
        },
      )
        .then((answer) => {
          // HITL: backend trả "[CẦN PHÊ DUYỆT] ..." khi agent muốn chạy risky tool
          const isHitl = answer.response.startsWith("[CẦN PHÊ DUYỆT]");
          setMessages((previous) =>
            previous.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    status: isHitl ? "pending_approval" : "complete",
                    content: answer.response,
                    citations: [],
                    question,
                    progressLabel: undefined,
                    // Cầu nối Trợ lý → Search: agent vừa search OpenAlex →
                    // hiện nút prefill (feedback 02/12)
                    openalexQuery: answer.openalex_query ?? "",
                    // Cầu nối Trợ lý → tab chức năng (feedback 05/12): agent
                    // vừa chạy workflow tool → nút mở đúng tab xem kết quả
                    actionHint: answer.action_hint ?? "",
                  }
                : message,
            ),
          );
        })
        .catch(() => {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === assistantId
                ? { ...message, status: "error" }
                : message,
            ),
          );
        })
        .finally(() => setIsAnswering(false));
    },
    [sessionId, collectedPapers, corpusPapers],
  );

  /** resumeAnswer → POST /chat/resume sau khi user Approve/Reject (HITL). */
  const resumeAnswer = useCallback(
    (assistantId: string, decision: "approve" | "reject") => {
      setIsAnswering(true);
      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId
            ? { ...message, status: "loading", content: "" }
            : message,
        ),
      );
      void import("@/lib/api").then(({ resumeChatAgent }) =>
        resumeChatAgent(sessionId, decision)
          .then((answer) => {
            setMessages((previous) =>
              previous.map((message) =>
                message.id === assistantId
                  ? {
                      ...message,
                      status: "complete",
                      content: answer.response,
                      question: message.question,
                    }
                  : message,
              ),
            );
          })
          .catch(() => {
            setMessages((previous) =>
              previous.map((message) =>
                message.id === assistantId
                  ? { ...message, status: "error" }
                  : message,
              ),
            );
          })
          .finally(() => setIsAnswering(false)),
      );
    },
    [sessionId],
  );

  const sendMessage = useCallback(
    (text: string) => {
      const question = text.trim();
      if (!question || isAnswering) return;

      const assistantId = `a-${Date.now()}`;
      setDraft("");
      // Tab Q&A gộp (audit UI 01/12): "chat" không còn TabsContent riêng —
      // setView("qa") + QaView fallback mode="chat" → đúng chế độ Trợ lý.
      setView("qa");
      setMessages((previous) => [
        ...previous,
        {
          id: `u-${Date.now()}`,
          role: "user",
          content: question,
          citations: [],
          status: "complete",
        },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          citations: [],
          status: "loading",
          question,
        },
      ]);
      requestAnswer(assistantId, question);
    },
    [isAnswering, requestAnswer],
  );

  const retryAnswer = useCallback(
    (assistantId: string) => {
      const message = messages.find((item) => item.id === assistantId);
      if (message?.question && !isAnswering) {
        requestAnswer(assistantId, message.question);
      }
    },
    [messages, isAnswering, requestAnswer],
  );

  const askAboutPaper = useCallback((paper: Paper) => {
    setActivePaperId(paper.id);
    // Tab Q&A gộp — "qa" + QaView fallback mode="chat" (Trợ lý)
    setView("qa");
    setDraft(
      `What are the main findings and limitations reported in "${paper.title}"?`,
    );
  }, []);

  const clearConversation = useCallback(() => setMessages([]), []);

  return {
    view,
    setView,
    collectedPapers,
    selectedIds,
    selectedPapers,
    corpusPapers,
    decisions,
    activePaper,
    selectPaper,
    toggleCollected,
    removeFromSession,
    toggleSelected,
    setDecision,
    searchForm,
    setSearchForm,
    search,
    runSearch,
    searchHistory,
    activeSearchId,
    selectSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
    messages,
    draft,
    setDraft,
    isAnswering,
    sendMessage,
    retryAnswer,
    askAboutPaper,
    clearConversation,
    ranking,
    rankingStatus,
    rankingError,
    customWeights,
    setWeights,
    refreshRanking,
    screenByPaper,
    screeningPendingIds,
    screeningErrors,
    retryScreening,
    resumeAnswer,
  };
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

export const getPaper = (id: string) =>
  (collectedPapersRegistry.get(id) ?? null) as Paper | null;

// Registry paper đã load theo session — để getPaper tra cứu trong ChatView.
const collectedPapersRegistry = new Map<string, Paper>();

/** Safe wrapper — trả {ok, error} để caller rollback + toast (không nuốt lỗi:
 *  BE 404 chưa screen / 422 Insufficient Evidence phải hiện cho user). */
async function submitReviewDecisionSafe(
  sessionId: string,
  paperId: string,
  decision: "accept" | "reject",
  onDone?: (response: ReviewDecisionResponse) => void,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { submitReviewDecision } = await import("@/lib/api");
    const resp = await submitReviewDecision(sessionId, paperId, decision);
    onDone?.(resp);
    return { ok: true };
  } catch (err) {
    console.error("Review decision failed:", err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Review decision failed",
    };
  }
}

export type ResearchWorkspace = ReturnType<typeof useResearchWorkspace>;
