import { afterEach, describe, expect, it, vi } from "vitest";

import { exportDocx, getExportHistory } from "./api";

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

it.each(["apa", "ieee", "bibtex"] as const)(
  "sends the selected %s bibliography format",
  async (format) => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    const send = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", send);
    await exportDocx("demo", 1, format);
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
      session_id: "demo",
      draft_id: 1,
      reference_format: format,
    });
  },
);
