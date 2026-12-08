import type { Paper, SearchForm } from "@/lib/research-papers";

export interface SearchState {
  status: "idle" | "loading" | "success" | "error";
  results: Paper[];
  ranForm: SearchForm | null;
  error: string | null;
  interpretedQuery?: string;
  variations?: { primary?: string; broader?: string; adjacent?: string };
  dateSortApplied?: boolean;
  termSuggestions?: string[];
}

export interface SearchHistoryEntry {
  id: string;
  form: SearchForm;
  resultCount: number;
  ranAt: string;
  state: SearchState;
}

export const EMPTY_SEARCH_STATE: SearchState = {
  status: "idle",
  results: [],
  ranForm: null,
  error: null,
};

export function combineSearchHistory(
  entries: SearchHistoryEntry[],
): SearchState {
  if (!entries.length) return EMPTY_SEARCH_STATE;
  const seen = new Set<string>();
  const results = entries.flatMap((entry) =>
    entry.state.results.filter((paper) => {
      if (seen.has(paper.id)) return false;
      seen.add(paper.id);
      return true;
    }),
  );
  return { status: "success", results, ranForm: null, error: null };
}

export function searchStateForFilter(
  entries: SearchHistoryEntry[],
  id: string | null,
): SearchState {
  return id === null
    ? combineSearchHistory(entries)
    : (entries.find((entry) => entry.id === id)?.state ?? EMPTY_SEARCH_STATE);
}

export function readSearchHistory(sessionId: string): SearchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(`litreview.searchHistory.${sessionId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SearchHistoryEntry =>
        typeof entry === "object" &&
        entry !== null &&
        typeof entry.id === "string" &&
        typeof entry.form?.query === "string" &&
        Array.isArray(entry.state?.results),
    );
  } catch {
    return [];
  }
}
