import { describe, expect, it } from "vitest";

import { normalizeInlineCitations } from "./chat-citations";

describe("normalizeInlineCitations", () => {
  it("maps single and multiple [cite:PAPER_ID_cN] tokens to numbered citations", () => {
    const input =
      "VOTE-RAG uses ensemble voting [cite:W7167464161_c1] while FVA-RAG verifies claims [cite:W7110920881_c1].";

    const result = normalizeInlineCitations(input);

    expect(result.content).toBe(
      "VOTE-RAG uses ensemble voting [1] while FVA-RAG verifies claims [2].",
    );
    expect(result.citations).toEqual(["W7167464161", "W7110920881"]);
  });

  it("collapses consecutive chunk citations from the same paper into one marker", () => {
    const input =
      "First paper [cite:W7167464161_c1]. Second paper [cite:W7110920881_c1][cite:W7110920881_c2] and again [cite:W7110920881_c3] [cite:W7110920881_c4].";

    const result = normalizeInlineCitations(input);

    expect(result.content).toBe(
      "First paper [1]. Second paper [2] and again [2].",
    );
    expect(result.citations).toEqual(["W7167464161", "W7110920881"]);
  });

  it("preserves existing citations and [1] markers when no [cite:...] tokens appear", () => {
    const input = "Summary with existing citation [1].";

    const result = normalizeInlineCitations(input, ["W12345"]);

    expect(result.content).toBe(input);
    expect(result.citations).toEqual(["W12345"]);
  });
});
