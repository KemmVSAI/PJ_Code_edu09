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
    screening?.review_status === "Accepted" ||
    screening?.review_status === "Overridden"
      ? "include"
      : screening?.review_status === "Rejected"
        ? "exclude"
        : screening?.ai_classification === "Not Relevant"
          ? "exclude"
          : "maybe";

  return {
    id: api.paper_id,
    title: api.title,
    authors: api.authors,
    venue: api.venue || "Not available",
    year: api.year ?? 0,
    publicationDate: api.publication_date ?? "",
    domain: DEFAULT_DOMAIN,
    citations: api.cited_by_count ?? 0, // sức ảnh hưởng theo OpenAlex — không phải độ liên quan
    doi: api.doi,
    keywords: [],
    abstract: api.abstract || "(Không có abstract — chỉ có metadata)",
    keyFinding: "", // không suy diễn — UI ẩn block khi rỗng (đừng hiển thị trống)
    limitation: "",
    relevance: Math.round(api.relevance_score ?? 0), // điểm OpenAlex cho query — nội bộ sắp xếp
    openAccess: api.open_access ?? "unknown",
    venueQuality: api.venue_quality ?? "unknown",
    bestPdfUrl: api.best_pdf_url ?? "",
    landingPageUrl: api.landing_page_url ?? "",
    license: api.license ?? "",
    aiRecommendation: decision,
    aiClassification: screening?.ai_classification ?? null,
    aiRationale: screening?.reason ?? "",
    evidence: [],
  };
}
