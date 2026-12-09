/**
 * Normalize inline `[cite:PAPER_ID_cN]` tokens returned by the RAG/Chat agent
 * into numbered `[1]`, `[2]` markers and append resolved paper IDs to `citations`.
 */
export function normalizeInlineCitations(
  content: string,
  existingCitations: string[] = [],
): { content: string; citations: string[] } {
  const citations: string[] = [];
  const indexByPaperId = new Map<string, number>();

  for (const id of existingCitations) {
    const trimmed = id.trim();
    if (!trimmed || indexByPaperId.has(trimmed)) continue;
    indexByPaperId.set(trimmed, citations.length + 1);
    citations.push(trimmed);
  }

  const normalizedContent = content
    .replace(/\[cite:([^\]]+)\]/g, (match, rawId: string) => {
      const paperId = rawId.trim().replace(/_c\d+$/i, "");
      if (!paperId) return match;
      let index = indexByPaperId.get(paperId);
      if (!index) {
        index = citations.length + 1;
        indexByPaperId.set(paperId, index);
        citations.push(paperId);
      }
      return `[${index}]`;
    })
    .replace(/(\[\d+\])(?:\s*\1)+/g, "$1");

  return { content: normalizedContent, citations };
}
