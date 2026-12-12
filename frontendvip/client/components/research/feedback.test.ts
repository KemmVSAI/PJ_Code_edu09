import { afterEach, expect, it, vi } from "vitest";
import {
  EMPTY_SEARCH_FORM,
  invalidYearRange,
  swapYears,
} from "@/lib/research-papers";
import { createScreeningBatch } from "./screening-batch";

afterEach(() => {
  vi.useRealTimers();
});

it("fixes reversed dates without resetting the query or other filters", () => {
  const form = {
    ...EMPTY_SEARCH_FORM,
    query: "chest x-ray",
    domain: "Medicine",
    author: "Lee",
    yearFrom: "2025",
    yearTo: "2020",
  };
  expect(invalidYearRange(form)).toBe(true);
  expect(swapYears(form)).toEqual({
    ...form,
    yearFrom: "2020",
    yearTo: "2025",
  });
  expect(invalidYearRange(swapYears(form))).toBe(false);
  expect(invalidYearRange({ ...form, yearTo: "all" })).toBe(false);
  expect(invalidYearRange({ ...form, yearTo: "2025" })).toBe(false);
});

it("batches up to ten papers, isolates sessions and allows retry", async () => {
  vi.useFakeTimers();
  const send = vi.fn(async (session: string, ids: string[]) => ({
    session,
    ids,
  }));
  const batch = createScreeningBatch(send);
  const first = batch("s", "0");
  expect(batch("s", "0")).toBe(first);
  for (let i = 1; i < 11; i++) batch("s", String(i));
  const other = batch("b", "0");
  await vi.advanceTimersByTimeAsync(400);
  expect(send).toHaveBeenCalledTimes(3);
  expect((await first).ids).toHaveLength(10);
  expect((await other).ids).toEqual(["0"]);
  expect(batch("s", "0")).not.toBe(first);
  await vi.runAllTimersAsync();
  expect(send).toHaveBeenCalledTimes(4);
});
