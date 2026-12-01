import { describe, expect, it } from "vitest";

import {
  getChatSuggestions,
  getEvidenceSuggestions,
  getSearchSuggestions,
} from "./research-suggestions";

describe("session research suggestions", () => {
  it("uses the current session title in every suggestion", () => {
    const topic = "AI hỗ trợ chẩn đoán bệnh tim?";
    const suggestions = [
      ...getSearchSuggestions(topic, "vi"),
      ...getChatSuggestions(topic, "vi"),
      ...getEvidenceSuggestions(topic, "vi"),
    ];

    expect(suggestions).toHaveLength(11);
    expect(
      suggestions.every((suggestion) =>
        suggestion.includes("AI hỗ trợ chẩn đoán bệnh tim"),
      ),
    ).toBe(true);
    expect(
      suggestions.every((suggestion) => !suggestion.includes("hallucination")),
    ).toBe(true);
  });

  it("follows the selected interface language and handles empty titles", () => {
    expect(getChatSuggestions("heart disease", "en")[0]).toMatch(/^What do/);
    expect(getEvidenceSuggestions("bệnh tim", "vi")[0]).toMatch(/^Nguồn nào/);
    expect(getSearchSuggestions("  ", "vi")).toEqual([]);
  });
});

  it("returns no suggestions for placeholder session topics (empty sessions)", () => {
    const viPlaceholder = "Câu hỏi nghiên cứu mới — hãy tìm kiếm ở tab Tìm kiếm học thuật";
    const enPlaceholder = "New research question — enter your query in the Search tab";
    expect(getSearchSuggestions(viPlaceholder, "vi")).toEqual([]);
    expect(getChatSuggestions(viPlaceholder, "vi")).toEqual([]);
    expect(getEvidenceSuggestions(viPlaceholder, "vi")).toEqual([]);
    expect(getSearchSuggestions(enPlaceholder, "en")).toEqual([]);
    expect(getChatSuggestions(enPlaceholder, "en")).toEqual([]);
  });
