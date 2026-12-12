import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readTour, saveTour } from "./onboarding";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    setItem: (key: string, value: string) => data.set(key, value),
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => data.delete(key),
  });
});
afterEach(() => {
  saveTour("", null);
  vi.unstubAllGlobals();
});

it("does not start on login or leak the tour to a different user", () => {
  expect(readTour("old")).toBeNull();
  saveTour("new", 0);
  expect(readTour("new")).toBe(0);
  expect(readTour("old")).toBeNull();
  saveTour("new", 1);
  expect(readTour("new")).toBe(1);
  saveTour("new", null);
  expect(readTour("new")).toBeNull();
});

it("continues only in the newly created session and clears on completion", () => {
  saveTour("new", 2, "first");
  expect(readTour("new")).toBeNull();
  expect(readTour("new", "second")).toBeNull();
  expect(readTour("new", "first")).toBe(2);
  saveTour("new", 3, "first");
  expect(readTour("new", "first")).toBe(3);
  saveTour("new", null);
  expect(readTour("new", "first")).toBeNull();
});

it("ignores broken browser state", () => {
  sessionStorage.setItem("litreview.onboarding", "bad data");
  expect(readTour("user")).toBeNull();
});
