/**
 * Adapter — map Paper từ backend API sang shape `Paper` mà UI components
 * của frontendvip đòi hỏi. Các trường không có trong MVP (domain/citations/
 * keywords/keyFinding/limitation/relevance/aiRecommendation) điền giá trị
 * trung tính, KHÔNG bịa.
 */
import type { Paper as ApiPaper } from "./api";
import type { Paper as UiPaper, PaperDecision } from "./research-papers";

/** Map source_type + abstract độ dài → domain gần nhất (trung tính). */
const DEFAULT_DOMAIN = "Computer Science" as const;

export function mapApiPaper(
  api: ApiPaper,
  screening?: {
    ai_classification: string | null;
    reason: string;
    review_status: string;
  },
): UiPaper {
  const isMetaOnly = api.source_type === "metadata_only";
  const decision: PaperDecision =
    screening?.review_status === "Accepted" || screening?.review_status === "Overridden"
      ? "include"
      : screening?.review_status === "Rejected"
        ? "exclude"
        : (screening?.ai_classification === "Not Relevant" ? "exclude" : "maybe");

  return {
    id: api.paper_id,
    title: api.title,
    authors: api.authors,
    venue: api.venue || "Not available",
    year: api.year ?? 0,
    domain: DEFAULT_DOMAIN,
    citations: 0, // OpenAlex cited_by_count chưa lấy trong MVP — không bịa
    doi: api.doi,
    keywords: [],
    abstract: api.abstract || "(Không có abstract — chỉ có metadata)",
    keyFinding: "", // không suy diễn — để trống, UI hiển thị N/A
    limitation: "",
    relevance: 0, // điểm retrieval không hiển thị như độ tin cậy (FR-RAG-09)
    aiRecommendation: decision,
    aiClassification: screening?.ai_classification ?? null,
    aiRationale: screening?.reason ?? "",
    evidence: [],
  };
}
