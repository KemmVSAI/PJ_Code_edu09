import type { DraftInfo, GeneratorClaim, Paper } from "@/lib/api";

export function resolveCitation<T extends GeneratorClaim>(
  index: number,
  matrix: DraftInfo["matrix"],
  papers: Paper[],
  claims: T[],
) {
  // The generator numbered sources in the order saved with this draft.
  const row = matrix[index - 1];
  const id = matrix.length ? row?.paper_id : papers[index - 1]?.paper_id;
  const paper = papers.find((entry) => entry.paper_id === id);
  const title =
    paper?.title || (typeof row?.title === "string" ? row.title : "");
  const linked =
    typeof id === "string"
      ? claims.filter((item) => item.paper_ids.includes(id))
      : [];
  const normalize = (text: string) =>
    text.replace(/\s+/g, " ").trim().toLowerCase();
  const abstract = normalize(paper?.abstract || "");
  // A multi-source claim can contain quotes from several papers.
  for (const claim of linked) {
    const quotes = claim.evidence_snippets.filter(
      (text) => text.trim() && abstract.includes(normalize(text)),
    );
    if (quotes.length) return { index, paper, title, claim, quotes };
  }
  return {
    index,
    paper,
    title,
    claim: linked[0] ?? null,
    quotes: [] as string[],
  };
}

export type Citation = ReturnType<typeof resolveCitation>;
