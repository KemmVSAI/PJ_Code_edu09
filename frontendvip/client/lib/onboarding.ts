export const tourTargets = [
  "#dashboard-heading",
  "#new-research-session",
  "#research-workflow",
  "#academic-search-query",
] as const;

export type TourStep = 0 | 1 | 2 | 3;

// A registration starts a tour only in its own tab. A regular login never starts one.
const storageKey = "litreview.onboarding";
let fallback: string | null = null;

export function saveTour(
  userId: string,
  step: TourStep | null,
  sessionId = "",
) {
  fallback = step === null ? null : JSON.stringify({ userId, step, sessionId });
  try {
    if (fallback === null) sessionStorage.removeItem(storageKey);
    else sessionStorage.setItem(storageKey, fallback);
  } catch {
    // Keep the tour usable when browser storage is disabled.
  }
}

export function readTour(userId: string, sessionId = ""): TourStep | null {
  let raw = fallback;
  try {
    raw = sessionStorage.getItem(storageKey);
  } catch {
    // Use the in-memory state for this tab.
  }
  if (!raw || !userId) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved.userId !== userId || saved.sessionId !== sessionId) return null;
    const step = saved.step;
    if (sessionId) return step === 2 || step === 3 ? step : null;
    return step === 0 || step === 1 ? step : null;
  } catch {
    return null;
  }
}
