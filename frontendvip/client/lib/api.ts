/**
 * API client — điểm DUY NHẤT gọi backend FastAPI.
 * Dev dùng Vite proxy cùng origin để không phụ thuộc hostname/CORS của trình duyệt.
 *
 * Thay thế mock data (research-data.ts / research-service.ts) bằng API thật
 * khớp src/api/routes.py:
 * - POST   /api/v1/sessions            — tạo Research Session (FR-SES-01)
 * - GET    /api/v1/sessions            — danh sách (Dashboard)
 * - GET    /api/v1/sessions/{id}       — chi tiết session (progress counts)
 * - POST   /api/v1/search              — Search OpenAlex (FR-SRCH-*)
 * - POST   /api/v1/sessions/papers     — thêm vào Working Set (FR-SRCH-03/04)
 * - GET    /api/v1/sessions/{id}/papers— Working Set
 * - POST   /api/v1/screen              — Smart Screening (FR-SCRN-*)
 * - GET    /api/v1/sessions/{id}/screening
 * - POST   /api/v1/screen/review       — Accept/Reject/Override (FR-SCRN-04)
 * - GET    /api/v1/sessions/{id}/corpus— Confirmed Corpus
 * - POST   /api/v1/summary             — Summary 5 trường (FR-SUMM-*)
 * - GET    /api/v1/sessions/{id}/summaries
 * - PATCH  /api/v1/sessions/{id}/papers/{pid}/summary — sửa trường
 * - POST   /api/v1/rag                 — Evidence-based RAG (FR-RAG-*)
 * - POST   /api/v1/generate            — Matrix + Draft (FR-GEN-*)
 * - POST   /api/v1/draft/approve       — Approval Snapshot (FR-APR-02)
 * - POST   /api/v1/export              — DOCX từ snapshot (FR-APR-05)
 */

export const API_BASE =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "" : "http://localhost:8000");

export interface GapPaper {
  paper_id: string;
  title: string;
  year: number | null;
  doi: string;
  abstract: string;
  source_type: "abstract" | "metadata_only";
  openalex_url: string;
  review: { decision: "addresses" | "does_not_address" | "unclear"; note: string; reviewed_at: string } | null;
}

export interface GapInvestigation {
  gap_id: number;
  hypothesis: string;
  eligibility_criteria: string;
  rationale: string;
  source_paper_ids: string[];
  assessment: "stale_corpus" | "search_incomplete" | "counterexample_found" | "review_needed" | "no_counterexample_in_searched_results";
  status: "unreviewed" | "bounded_gap" | "refuted";
  stale: boolean;
  scope_note: string;
  created_at: string;
  search_runs: Array<{ query: string; source: string; searched_at: string; total_results: number; max_results: number; year_from: number | null; year_to: number | null; error: string; result_ids: string[] }>;
  papers: GapPaper[];
}

export async function suggestResearchGap(sessionId: string): Promise<{ hypothesis: string; search_query: string; rationale: string; source_paper_ids: string[] }> {
  return handle(await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/gaps/suggest`, {
    method: "POST", headers: authHeaders(),
  }));
}

export async function checkResearchGap(sessionId: string, hypothesis: string, searchQuery: string, eligibilityCriteria: string, yearFrom?: number, yearTo?: number, rationale = "", sourcePaperIds: string[] = []): Promise<GapInvestigation> {
  return handle(await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/gaps`, {
    method: "POST", headers: authHeaders(),
    body: JSON.stringify({ session_id: sessionId, hypothesis, search_query: searchQuery, eligibility_criteria: eligibilityCriteria, year_from: yearFrom, year_to: yearTo, rationale, source_paper_ids: sourcePaperIds }),
  }));
}

export async function listResearchGaps(sessionId: string): Promise<GapInvestigation[]> {
  return handle(await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/gaps`, { headers: authHeaders() }));
}

export async function reviewResearchGapPaper(sessionId: string, gapId: number, paperId: string, decision: string, note: string): Promise<GapInvestigation> {
  return handle(await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/gaps/${gapId}/papers/${encodeURIComponent(paperId)}`, {
    method: "PUT", headers: authHeaders(), body: JSON.stringify({ decision, note }),
  }));
}

export async function finalizeResearchGap(sessionId: string, gapId: number, status: "bounded_gap" | "refuted"): Promise<GapInvestigation> {
  return handle(await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/gaps/${gapId}/finalize`, {
    method: "POST", headers: authHeaders(), body: JSON.stringify({ status }),
  }));
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function handle<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const body = (await resp.json().catch(() => ({}))) as { detail?: string };
    // 401 giữa phiên (token hết hạn/thu hồi) → logout + đá về login —
    // không thì user kẹt với toast lỗi mỗi action (audit 30/11 D4).
    // Bỏ qua các auth endpoint để trang login tự xử lý lỗi của chính nó.
    if (
      resp.status === 401 &&
      !resp.url.includes("/api/v1/auth/login") &&
      !resp.url.includes("/api/v1/auth/register")
    ) {
      localStorage.removeItem("litreview.token");
      window.location.href = "/login";
      throw new Error("Phiên đăng nhập đã hết hạn — vui lòng đăng nhập lại");
    }
    // 429 rate limit — hiện thời gian chờ từ Retry-After header (BE set)
    if (resp.status === 429) {
      const retryAfter = resp.headers.get("Retry-After");
      const wait = retryAfter ? ` Vui lòng thử lại sau ~${retryAfter}s.` : "";
      throw new Error(`${body.detail ?? "Quá nhiều yêu cầu"}${wait}`);
    }
    throw new ApiError(body.detail ?? `Lỗi ${resp.status} từ API`, resp.status);
  }
  return (await resp.json()) as T;
}

// ── Auth (đăng ký / đăng nhập — bearer token) ──

export interface AuthUser {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

/** Header chuẩn kèm token (nếu có) — mọi call cần auth dùng helper này. */
export function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("litreview.token");
  return token
    ? {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Accept-Language":
          localStorage.getItem("litreview.language") === "en" ? "en" : "vi",
      }
    : {
        "Content-Type": "application/json",
        "Accept-Language":
          localStorage.getItem("litreview.language") === "en" ? "en" : "vi",
      };
}

export async function translateSourceTexts(
  sessionId: string,
  texts: string[],
): Promise<string[]> {
  const translated: string[] = [];
  for (let offset = 0; offset < texts.length; offset += 10) {
    const result = await handle<{ texts: string[] }>(
      await fetch(`${API_BASE}/api/v1/translate`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          session_id: sessionId,
          texts: texts.slice(offset, offset + 10),
        }),
      }),
    );
    translated.push(...result.texts);
  }
  return translated;
}

export async function registerUser(
  email: string,
  displayName: string,
  password: string,
): Promise<AuthResponse> {
  return handle<AuthResponse>(
    await fetch(`${API_BASE}/api/v1/auth/register`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ email, display_name: displayName, password }),
    }),
  );
}

export async function loginUser(
  email: string,
  password: string,
): Promise<AuthResponse> {
  return handle<AuthResponse>(
    await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ email, password }),
    }),
  );
}

export async function logoutUser(): Promise<void> {
  const token = localStorage.getItem("litreview.token");
  if (!token) return;
  await fetch(`${API_BASE}/api/v1/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {
    /* logout server fail — vẫn xoá token local (fail-safe cho UX, không mất dữ liệu) */
  });
}

export async function fetchMe(): Promise<AuthUser> {
  const token = localStorage.getItem("litreview.token");
  if (!token) throw new Error("Chưa đăng nhập");
  const resp = await fetch(`${API_BASE}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    // Token chết → xoá luôn để không lặp lỗi mỗi request
    localStorage.removeItem("litreview.token");
    throw new Error("Token không hợp lệ");
  }
  const body = (await resp.json()) as { user: AuthUser };
  return body.user;
}

// ── Session ──

export interface SessionInfo {
  session_id: string;
  research_question: string;
  corpus_version: number;
  created_at: string;
  updated_at?: string | null;
  papers_count?: number;
  corpus_count?: number;
  draft_status?: string | null;
}

export async function createSession(
  researchQuestion: string,
): Promise<SessionInfo> {
  const resp = await fetch(`${API_BASE}/api/v1/sessions`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ message: researchQuestion }),
  });
  return handle<SessionInfo>(resp);
}

/** Sync research_question của session (feedback 01/12 — bỏ form New Session:
 *  query user nhập phải chảy ngược lại session, không thì Dashboard/Assistant
 *  hiện placeholder mãi). Lỗi sync → caller hiển thị, không chặn search. */
export async function updateSessionQuestion(
  sessionId: string,
  researchQuestion: string,
): Promise<SessionInfo> {
  return handle<SessionInfo>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ research_question: researchQuestion }),
    }),
  );
}

export async function listSessions(limit = 20): Promise<SessionInfo[]> {
  return handle<SessionInfo[]>(
    await fetch(`${API_BASE}/api/v1/sessions?limit=${limit}`, {
      headers: authHeaders(),
    }),
  );
}

export async function getSession(sessionId: string): Promise<SessionInfo> {
  return handle<SessionInfo>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}`, {
      headers: authHeaders(),
    }),
  );
}

export async function deleteSession(sessionId: string): Promise<void> {
  const resp = await fetch(
    `${API_BASE}/api/v1/sessions/${encodeURIComponent(sessionId)}`,
    { method: "DELETE", headers: authHeaders() },
  );
  if (!resp.ok) await handle<never>(resp);
}

// ── Search + Working Set ──

export interface Paper {
  paper_id: string;
  session_id: string;
  title: string;
  authors: string[];
  year: number | null;
  publication_date?: string;
  venue: string;
  doi: string;
  abstract: string;
  source_type: "metadata_only" | "abstract";
  openalex_url: string;
  cited_by_count: number;
  relevance_score: number;
  /** Open access vs close access (paywall) — từ oa_status của OpenAlex */
  open_access: "open" | "closed" | "unknown";
  /** Hạng venue: A-star/A (CORE — hội nghị), Q1/Q2 (SJR — tạp chí), unranked/unknown */
  venue_quality:
    "A*" | "A" | "B" | "C" | "Q1" | "Q2" | "Q3" | "unranked" | "unknown";
  /** URL PDF từ best_oa_location OpenAlex (pass-through) — rỗng nếu không có */
  best_pdf_url: string;
  /** Landing page nguồn xuất bản — rỗng nếu không có */
  landing_page_url: string;
  /** License bản open-access (cc-by, cc-by-nc…) — rỗng nếu không rõ */
  license?: string;
}

export interface SearchResponse {
  session_id: string;
  query: string;
  results: Paper[];
  total_results: number;
  truncated: boolean;
  error: string;
  /** Keywords AI đã dịch từ câu tự nhiên — FE hiện "AI đã hiểu: ..." */
  interpreted_query?: string;
  /** primary/broader/adjacent — chip gợi ý biến thể (quyết định 1) */
  query_variations?: { primary?: string; broader?: string; adjacent?: string };
  date_sort_applied?: boolean;
  term_suggestions?: string[];
}

export async function searchPapers(
  sessionId: string,
  query: string,
  maxResults = 10,
  filters?: { yearFrom?: string; yearTo?: string; author?: string },
): Promise<SearchResponse> {
  return handle<SearchResponse>(
    await fetch(`${API_BASE}/api/v1/search`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        query,
        max_results: maxResults,
        ...(filters?.yearFrom && filters.yearFrom !== "all"
          ? { year_from: Number(filters.yearFrom) }
          : {}),
        ...(filters?.yearTo && filters.yearTo !== "all"
          ? { year_to: Number(filters.yearTo) }
          : {}),
        ...(filters?.author?.trim() ? { author: filters.author.trim() } : {}),
      }),
    }),
  );
}

export interface AddPapersResponse {
  session_id: string;
  added: Paper[];
  skipped_duplicates: string[];
  working_set: Paper[];
}

// ── Paper Ranking (tách biệt với AI Screening — ranking chỉ tính điểm + sắp xếp) ──

export type RankingComponent =
  "semantic" | "keyword" | "methodology" | "recency";

export interface RankingComponentScore {
  component: RankingComponent;
  score: number | null; // null = thiếu dữ kiện, không bịa
  weight_applied: number; // trọng số đã chuẩn hoá/redistribute
  weight_default: number;
  available: boolean;
}

export interface RankedPaper {
  paper_id: string;
  title: string;
  total_score: number | null;
  rank: number; // 0 = không xếp được (thiếu dữ kiện)
  components: RankingComponentScore[];
  explanation: string;
  data_complete: boolean;
  missing: RankingComponent[];
}

export interface RankResponse {
  session_id: string;
  research_question: string;
  ranked: RankedPaper[];
  weights_default: Record<RankingComponent, number>;
  error: string;
}

export async function rankPapers(
  sessionId: string,
  paperIds?: string[],
  weights?: Partial<Record<RankingComponent, number>>,
): Promise<RankResponse> {
  return handle<RankResponse>(
    await fetch(`${API_BASE}/api/v1/rank`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        ...(paperIds?.length ? { paper_ids: paperIds } : {}),
        ...(weights ? { weights } : {}),
      }),
    }),
  );
}

export async function addPapers(
  sessionId: string,
  paperIds: string[],
): Promise<AddPapersResponse> {
  return handle<AddPapersResponse>(
    await fetch(`${API_BASE}/api/v1/sessions/papers`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId, paper_ids: paperIds }),
    }),
  );
}

export async function getWorkingSet(sessionId: string): Promise<Paper[]> {
  return handle<Paper[]>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/papers`, {
      headers: authHeaders(),
    }),
  );
}

export async function removePaperFromSession(
  sessionId: string,
  paperId: string,
): Promise<void> {
  await handle<{ removed: boolean }>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${encodeURIComponent(sessionId)}/papers/${encodeURIComponent(paperId)}`,
      {
        method: "DELETE",
        headers: authHeaders(),
      },
    ),
  );
}

// ── Screening ──

export type ScreeningLabel =
  "Relevant" | "Partially Relevant" | "Not Relevant" | "Insufficient Evidence";
export type ReviewStatus =
  "Pending Review" | "Accepted" | "Rejected" | "Overridden";

export interface ScreeningEvidence {
  source_type: "metadata_only" | "abstract";
  source_reference: string;
  snippet: string;
}

export interface ScreeningItem {
  paper_id: string;
  title: string;
  classification_status:
    "pending" | "processing" | "completed" | "failed" | "timeout";
  classification_error: string;
  ai_classification: ScreeningLabel | null;
  reason: string;
  evidence: ScreeningEvidence | null;
  review_status: ReviewStatus;
  final_classification: ScreeningLabel | null;
  override_note: string;
}

export async function screenPapers(sessionId: string, paperIds?: string[]) {
  return handle<{
    session_id: string;
    results: ScreeningItem[];
    summary: Record<string, unknown>;
  }>(
    await fetch(`${API_BASE}/api/v1/screen`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        ...(paperIds ? { paper_ids: paperIds } : {}),
      }),
    }),
  );
}

export async function getScreeningResults(
  sessionId: string,
): Promise<ScreeningItem[]> {
  return handle<ScreeningItem[]>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/screening`, {
      headers: authHeaders(),
    }),
  );
}

export interface ReviewDecisionResponse {
  session_id: string;
  paper_id: string;
  review_status: ReviewStatus;
  final_classification: ScreeningLabel | null;
  corpus_version: number;
  in_corpus: boolean;
}

export async function submitReviewDecision(
  sessionId: string,
  paperId: string,
  decision: "accept" | "reject" | "override",
  finalClassification?: ScreeningLabel,
  overrideNote?: string,
): Promise<ReviewDecisionResponse> {
  return handle<ReviewDecisionResponse>(
    await fetch(`${API_BASE}/api/v1/screen/review`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        paper_id: paperId,
        decision,
        ...(finalClassification
          ? { final_classification: finalClassification }
          : {}),
        ...(overrideNote ? { override_note: overrideNote } : {}),
      }),
    }),
  );
}

export async function getCorpus(sessionId: string): Promise<Paper[]> {
  return handle<Paper[]>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/corpus`, {
      headers: authHeaders(),
    }),
  );
}

// ── Summary ──

export interface SummaryField {
  source_quote?: string;
  value: string;
  not_mentioned: boolean;
  provenance: string;
  user_edited?: boolean;
}

export interface SummaryInfo {
  paper_id: string;
  summary_status: "pending" | "processing" | "completed" | "failed" | "timeout";
  summary_error?: string;
  fields: Record<string, SummaryField>;
  source_type: string;
  language?: "vi" | "en";
  user_edited: boolean;
  truncated: boolean;
  /** Field approvals (fix #4 audit 28/11) — field_name -> true (user đã duyệt) */
  approvals?: Record<string, boolean>;
}

export async function summarizePaper(
  sessionId: string,
  paperId: string,
): Promise<SummaryInfo> {
  return handle<SummaryInfo>(
    await fetch(`${API_BASE}/api/v1/summary`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId, paper_id: paperId }),
    }),
  );
}

export async function getSummaries(sessionId: string): Promise<SummaryInfo[]> {
  return handle<SummaryInfo[]>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/summaries`, {
      headers: authHeaders(),
    }),
  );
}

export async function editSummaryField(
  sessionId: string,
  paperId: string,
  fieldName: string,
  value: string,
): Promise<SummaryInfo> {
  return handle<SummaryInfo>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${sessionId}/papers/${paperId}/summary`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ field_name: fieldName, value }),
      },
    ),
  );
}

/** Persist tick Approve của user cho 1 trường summary (fix #4 audit 28/11). */
export async function updateSummaryApproval(
  sessionId: string,
  paperId: string,
  fieldName: string,
  approved: boolean,
): Promise<SummaryInfo> {
  return handle<SummaryInfo>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${sessionId}/papers/${paperId}/summary/approval`,
      {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ field_name: fieldName, approved }),
      },
    ),
  );
}

// ── RAG ──

export type AnswerStatus =
  | "sufficient_evidence"
  | "insufficient_evidence"
  | "no_matching_evidence"
  | "failed";

export interface RAGCitation {
  paper_id: string;
  chunk_id: string;
  snippet: string;
  source_type: string;
  title: string;
}

export interface RAGResult {
  session_id: string;
  question: string;
  answer_status: AnswerStatus;
  answer: string;
  citations: RAGCitation[];
  corpus_version: number;
}

export async function askRAG(
  sessionId: string,
  question: string,
): Promise<RAGResult> {
  return handle<RAGResult>(
    await fetch(`${API_BASE}/api/v1/rag`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId, question }),
    }),
  );
}

export async function getRAGHistory(sessionId: string): Promise<RAGResult[]> {
  return handle<RAGResult[]>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/rag`, {
      headers: authHeaders(),
    }),
  );
}

// ── Generator + Draft + Approval + Export ──

export interface GeneratorClaim {
  original_claim_text?: string;
  claim_text: string;
  claim_type: "factual" | "synthesis" | "interpretation";
  paper_ids: string[];
  evidence_snippets: string[];
  support_status: "supported" | "partially_supported" | "unsupported";
  /** NLI judge note (feedback FB-10): lý do hạ grade — hiện dưới claim */
  nli_note?: string;
}

export interface DraftInfo {
  session_id?: string;
  generation_status?: "completed" | "failed" | "timeout" | "no_draft";
  generation_error?: string;
  draft_id?: number;
  content: string;
  matrix: Record<string, unknown>[];
  claims: GeneratorClaim[];
  unsupported_count: number;
  status: string;
  corpus_version: number;
  content_hash: string;
}

export async function generateDraft(sessionId: string): Promise<DraftInfo> {
  return handle<DraftInfo>(
    await fetch(`${API_BASE}/api/v1/generate`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId }),
    }),
  );
}

export async function getDraft(sessionId: string): Promise<DraftInfo> {
  return handle<DraftInfo>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/draft`, {
      headers: authHeaders(),
    }),
  );
}

/** Sửa nội dung draft (FR-APR-03/07) — hash tính lại, status về Pending Review. */
export async function updateDraftContent(
  sessionId: string,
  draftId: number,
  content: string,
): Promise<DraftInfo> {
  return handle<DraftInfo>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/draft/content`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ draft_id: draftId, content }),
    }),
  );
}

export async function updateDraftClaims(
  sessionId: string,
  draftId: number,
  claims: GeneratorClaim[],
): Promise<DraftInfo> {
  return handle<DraftInfo>(
    await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/draft/claims`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ draft_id: draftId, claims }),
    }),
  );
}

export async function verifyDraftClaims(
  sessionId: string,
  draftId: number,
  claimIndex?: number,
): Promise<DraftInfo> {
  return handle<DraftInfo>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${sessionId}/draft/claims/verify`,
      {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ draft_id: draftId, claim_index: claimIndex }),
      },
    ),
  );
}

export interface ApprovalInfo {
  approval_id: number;
  session_id: string;
  draft_id: number;
  approved_version: number;
  approved_content_hash: string;
  approved_corpus_version: number;
  status: "Active" | "Invalidated";
  approved_at: string;
}

export async function approveDraft(
  sessionId: string,
  draftId: number,
): Promise<ApprovalInfo> {
  return handle<ApprovalInfo>(
    await fetch(`${API_BASE}/api/v1/draft/approve`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId, draft_id: draftId }),
    }),
  );
}

export async function getApproval(
  sessionId: string,
  draftId: number,
): Promise<ApprovalInfo> {
  return handle<ApprovalInfo>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${sessionId}/approval?draft_id=${draftId}`,
      { headers: authHeaders() },
    ),
  );
}

export interface ExportRecord {
  export_id: number;
  approval_id: number;
  file_name: string;
  export_file_hash: string;
  exported_at: string;
}

export async function getExportHistory(
  sessionId: string,
  approvalId: number,
): Promise<ExportRecord[]> {
  return handle<ExportRecord[]>(
    await fetch(
      `${API_BASE}/api/v1/sessions/${sessionId}/exports?approval_id=${approvalId}`,
      { headers: authHeaders() },
    ),
  );
}

export interface ExportResult {
  export_id: number;
  approval_id: number;
  file_name: string;
  export_file_hash: string;
  exported_at: string;
  file_base64: string;
  approved_content_hash: string;
}

export type ReferenceFormat = "apa" | "ieee" | "bibtex";

export async function exportDocx(
  sessionId: string,
  draftId: number,
  referenceFormat: ReferenceFormat = "apa",
): Promise<ExportResult> {
  return handle<ExportResult>(
    await fetch(`${API_BASE}/api/v1/export`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        draft_id: draftId,
        reference_format: referenceFormat,
      }),
    }),
  );
}

/** Tải file DOCX từ base64 về máy người dùng. */
export function downloadDocx(result: ExportResult): void {
  const binary = atob(result.file_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = result.file_name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── Chat agent ──

export interface ChatResponse {
  response: string;
  analysis: string;
  session_id: string;
  /** Keywords search_openalex vừa chạy — FE hiện nút "Mở trong Academic Search" */
  openalex_query?: string;
  /** Tab gợi ý mở sau workflow tool (run_screening→screening, generate_synthesis→compare) */
  action_hint?: string;
}

export interface ChatHistoryMessage {
  message_id: number;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  status: string;
  refusal_reason: string;
  created_at: string;
}

/** Streaming chat — SSE progress theo node agent + response cuối
 *  (feedback 03/12: cho user thấy agent đang làm gì thay vì spinner tĩnh).
 *  onProgress nhận label tiếng Việt từ BE. Trả câu trả lời cuối. */
export async function chatAgentStream(
  message: string,
  sessionId: string,
  onProgress: (stage: string, label: string) => void,
): Promise<ChatResponse> {
  const token = localStorage.getItem("litreview.token");
  const resp = await fetch(`${API_BASE}/api/v1/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, session_id: sessionId }),
  });
  if (!resp.ok) {
    const body = (await resp.json().catch(() => ({}))) as { detail?: string };
    if (resp.status === 401 && !resp.url.includes("/auth/login")) {
      localStorage.removeItem("litreview.token");
      window.location.href = "/login";
      throw new Error("Phiên đăng nhập đã hết hạn — vui lòng đăng nhập lại");
    }
    if (resp.status === 429) {
      const retryAfter = resp.headers.get("Retry-After");
      const wait = retryAfter ? ` Vui lòng thử lại sau ~${retryAfter}s.` : "";
      throw new Error(`${body.detail ?? "Quá nhiều yêu cầu"}${wait}`);
    }
    throw new Error(body.detail ?? `Lỗi ${resp.status} từ API`);
  }

  const reader = resp.body?.getReader();
  if (!reader) throw new Error("Streaming không được hỗ trợ");
  const decoder = new TextDecoder();
  let buffer = "";
  let final: ChatResponse | null = null;

  // Đọc SSE frames — tách theo newline kép (chuẩn text/event-stream)
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const line = frame.trim();
      if (!line.startsWith("data: ")) continue;
      const event = JSON.parse(line.slice(6)) as {
        type: string;
        response?: string;
        analysis?: string;
        openalex_query?: string;
        action_hint?: string;
        stage?: string;
        label?: string;
        message?: string;
      };
      if (event.type === "progress") {
        onProgress(event.stage ?? "", event.label ?? "");
      } else if (event.type === "done") {
        final = {
          response: event.response ?? "",
          analysis: event.analysis ?? "",
          session_id: sessionId,
          openalex_query: event.openalex_query ?? "",
          action_hint: event.action_hint ?? "",
        };
      } else if (event.type === "error") {
        throw new Error(event.message ?? "AI service error");
      }
    }
  }
  // HITL interrupt (stream path): done event analysis="HITL interrupt" — response
  // bắt đầu "[CẦN PHÊ DUYỆT]" (cùng contract với /chat non-stream).
  if (!final) throw new Error("Không nhận được câu trả lời từ AI");
  return final;
}

export async function chatAgent(
  message: string,
  sessionId: string,
): Promise<ChatResponse> {
  return handle<ChatResponse>(
    await fetch(`${API_BASE}/api/v1/chat`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ message, session_id: sessionId }),
    }),
  );
}

export async function resumeChatAgent(
  sessionId: string,
  decision: "approve" | "reject",
): Promise<ChatResponse> {
  return handle<ChatResponse>(
    await fetch(`${API_BASE}/api/v1/chat/resume`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ session_id: sessionId, resume: decision }),
    }),
  );
}

/** Khôi phục hội thoại — GET /chat/history (fix audit 29/11: chat mất trắng
 *  khi navigate đi rồi quay lại / F5). */
export async function getChatHistory(
  sessionId: string,
): Promise<ChatHistoryMessage[]> {
  return handle<ChatHistoryMessage[]>(
    await fetch(
      `${API_BASE}/api/v1/chat/history?session_id=${encodeURIComponent(sessionId)}`,
      {
        headers: authHeaders(),
      },
    ),
  );
}
