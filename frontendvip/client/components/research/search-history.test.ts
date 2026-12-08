import { describe, expect, it } from "vitest";
import { EMPTY_SEARCH_FORM, type Paper } from "@/lib/research-papers";
import {
  combineSearchHistory,
  searchStateForFilter,
  type SearchHistoryEntry,
} from "./search-history";

const paper = (id: string) => ({ id }) as Paper;
const entry = (id: string, ids: string[]): SearchHistoryEntry => ({
  id,
  form: { ...EMPTY_SEARCH_FORM, query: id },
  resultCount: ids.length,
  ranAt: "10:00",
  state: {
    status: "success",
    results: ids.map(paper),
    ranForm: { ...EMPTY_SEARCH_FORM, query: id },
    error: null,
  },
});

describe("search question filters", () => {
  it("combines searches without duplicating the same paper", () => {
    const view = combineSearchHistory([
      entry("newer question", ["A", "B"]),
      entry("older question", ["B", "C"]),
    ]);
    expect(view.results.map((item) => item.id)).toEqual(["A", "B", "C"]);
    expect(view.ranForm).toBeNull();
  });

  it("updates the all view when a question is removed", () => {
    const searches = [entry("first", ["A"]), entry("second", ["B"])];
    expect(
      combineSearchHistory(
        searches.filter((item) => item.id !== "first"),
      ).results.map((item) => item.id),
    ).toEqual(["B"]);
    expect(combineSearchHistory([]).status).toBe("idle");
  });

  it("selects the saved results of one question without a new request", () => {
    const searches = [entry("first", ["A"]), entry("second", ["B"])];
    expect(
      searchStateForFilter(searches, "second").results.map((item) => item.id),
    ).toEqual(["B"]);
    expect(
      searchStateForFilter(searches, null).results.map((item) => item.id),
    ).toEqual(["A", "B"]);
  });
});
