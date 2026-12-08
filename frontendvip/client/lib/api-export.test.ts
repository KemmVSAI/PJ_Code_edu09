import { afterEach, describe, expect, it, vi } from "vitest";

import { getExportHistory } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getExportHistory", () => {
  it("sends the signed-in user's token when loading exports", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) =>
        key === "litreview.token" ? "test-token" : null,
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getExportHistory("session-1", 4)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/sessions/session-1/exports?approval_id=4"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      }),
    );
  });
});
