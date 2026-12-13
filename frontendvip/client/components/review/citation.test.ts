import { describe, expect, it } from "vitest";
import type { GeneratorClaim, Paper } from "@/lib/api";
import { resolveCitation } from "./citation";

const matrix = [
  { paper_id: "a", title: "Study A" },
  { paper_id: "b", title: "Study B" },
];
const papers = [
  { ...matrix[1], abstract: "Other result." },
  { ...matrix[0], abstract: "The first   result." },
] as Paper[];
const claim: GeneratorClaim = {
  claim_text: "Results",
  claim_type: "synthesis",
  paper_ids: ["a", "b"],
  evidence_snippets: ["Other result", "First result"],
  support_status: "supported",
};

describe("draft citations", () => {
  it("uses draft order and isolates the matching passage for each paper", () => {
    expect(resolveCitation(1, matrix, papers, [claim])).toMatchObject({
      paper: papers[1],
      quotes: ["First result"],
    });
    expect(resolveCitation(2, matrix, papers, [claim]).quotes).toEqual([
      "Other result",
    ]);
  });
  it("keeps a removed source's title without substituting the next paper", () => {
    expect(resolveCitation(1, matrix, [papers[0]], [claim])).toMatchObject({
      paper: undefined,
      title: "Study A",
      quotes: [],
    });
  });
  it("uses corpus order for legacy drafts without a matrix or claims", () => {
    expect(resolveCitation(1, [], papers, [])).toMatchObject({
      paper: papers[0],
      claim: null,
      quotes: [],
    });
  });
  it("does not associate an extra corpus paper with a missing marker", () => {
    expect(
      resolveCitation(2, matrix.slice(0, 1), papers, [claim]),
    ).toMatchObject({ paper: undefined, claim: null, quotes: [] });
  });
});
