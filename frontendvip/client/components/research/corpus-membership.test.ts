import { describe, expect, it } from "vitest";
import { isConfirmedCorpusMember } from "./corpus-membership";

describe("Confirmed Corpus membership", () => {
  it("keeps an accepted Not Relevant paper out of summary and comparison", () => {
    expect(
      isConfirmedCorpusMember({
        review_status: "Accepted",
        final_classification: "Not Relevant",
      }),
    ).toBe(false);
  });

  it("includes only accepted or overridden relevant papers", () => {
    expect(
      isConfirmedCorpusMember({
        review_status: "Accepted",
        final_classification: "Relevant",
      }),
    ).toBe(true);
    expect(
      isConfirmedCorpusMember({
        review_status: "Overridden",
        final_classification: "Partially Relevant",
      }),
    ).toBe(true);
    expect(
      isConfirmedCorpusMember({
        review_status: "Pending Review",
        final_classification: "Relevant",
      }),
    ).toBe(false);
  });
});
