import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicClient } from "./supabase";
import supabase from "./supabase.ts?raw";
import { BUILD_WAITS_MS, VISIT_WAITS_MS, retryingFetch } from "./retrying-fetch";

const URL = "https://db.example/rest/v1/rpc/get_entity";
const answer = (status: number) => new Response(`status ${status}`, { status });

async function settle<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => () => value,
    (error: unknown) => () => {
      throw error;
    },
  );
  await vi.runAllTimersAsync();
  return (await settled)();
}

describe("reads that fail for a moment", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("asks again after a server error, a rate limit or a dropped connection, since one such failure among the thousands of reads of a build would throw the whole build away", async () => {
    for (const failure of [() => answer(500), () => answer(503), () => answer(504), () => answer(429), () => Promise.reject(new TypeError("fetch failed"))]) {
      const base = vi.fn<typeof fetch>().mockImplementationOnce(async () => failure()).mockImplementation(async () => answer(200));
      const response = await settle(retryingFetch(base)(URL, { method: "POST", body: "{}" }));
      expect(response.status).toBe(200);
      expect(base).toHaveBeenCalledTimes(2);
      expect(base).toHaveBeenLastCalledWith(URL, expect.objectContaining({ method: "POST", body: "{}" }));
    }
  });

  it("sends every try with an abort signal, since React answers a repeated GET of one render with the first response, a failure included, unless a signal is given", async () => {
    const base = vi.fn<typeof fetch>(async () => answer(500));
    await settle(retryingFetch(base)(URL));
    for (const [, init] of base.mock.calls) expect(init?.signal).toBeInstanceOf(AbortSignal);

    const caller = new AbortController();
    const withSignal = vi.fn<typeof fetch>(async () => answer(200));
    await settle(retryingFetch(withSignal)(URL, { signal: caller.signal }));
    expect(withSignal.mock.calls[0][1]?.signal).toBe(caller.signal);
  });

  it("reads a failed answer to its end instead of cancelling it, since cancelling one copy of a shared answer never finishes and would leave a build hanging", async () => {
    const failed = answer(500);
    const cancel = vi.spyOn(failed.body!, "cancel");
    const base = vi.fn<typeof fetch>().mockResolvedValueOnce(failed).mockResolvedValue(answer(200));
    await settle(retryingFetch(base)(URL));
    expect(failed.bodyUsed).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
  });

  it("gives up after three more tries and hands back the failure itself, so a build stops instead of publishing empty pages", async () => {
    const failing = vi.fn<typeof fetch>(async () => answer(500));
    expect((await settle(retryingFetch(failing)(URL))).status).toBe(500);
    expect(failing).toHaveBeenCalledTimes(1 + BUILD_WAITS_MS.length);

    const unreachable = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("fetch failed")));
    await expect(settle(retryingFetch(unreachable)(URL))).rejects.toThrow("fetch failed");
    expect(unreachable).toHaveBeenCalledTimes(1 + BUILD_WAITS_MS.length);
  });

  it("asks only once more, after a moment, while someone waits for a page, since three more tries would hold the reader for seconds and press a database that is already struggling", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    const failing = vi.fn<typeof fetch>(async () => answer(500));
    expect((await settle(retryingFetch(failing)(URL))).status).toBe(500);
    expect(failing).toHaveBeenCalledTimes(2);
    expect(VISIT_WAITS_MS).toEqual([300]);
  });

  it("waits longer each time and at most about four seconds in all during a build, so a busy database gets room", () => {
    expect([...BUILD_WAITS_MS].sort((a, b) => a - b)).toEqual([...BUILD_WAITS_MS]);
    expect(BUILD_WAITS_MS).toHaveLength(3);
    expect(BUILD_WAITS_MS.reduce((sum, ms) => sum + ms, 0)).toBeLessThanOrEqual(4000);
  });

  it("does not ask again when the answer will not change: a success, or a request the server refuses", async () => {
    for (const status of [200, 400, 401, 404, 406]) {
      const base = vi.fn<typeof fetch>(async () => answer(status));
      expect((await settle(retryingFetch(base)(URL))).status).toBe(status);
      expect(base).toHaveBeenCalledTimes(1);
    }
  });

  it("stops at once when the caller has given up, even while waiting, so the three-second limit before a page is drawn still holds", async () => {
    const reason = new DOMException("too slow", "TimeoutError");
    const caller = new AbortController();
    const base = vi.fn<typeof fetch>(async () => answer(500));
    const pending = retryingFetch(base)(URL, { signal: caller.signal });
    const rejected = expect(pending).rejects.toBe(reason);
    await vi.advanceTimersByTimeAsync(BUILD_WAITS_MS[0] / 2);
    caller.abort(reason);
    await rejected;
    expect(base).toHaveBeenCalledTimes(1);

    const gone = new AbortController();
    gone.abort(reason);
    const aborted = vi.fn<typeof fetch>(async () => Promise.reject(reason));
    await expect(settle(retryingFetch(aborted)(URL, { signal: gone.signal }))).rejects.toBe(reason);
    expect(aborted).toHaveBeenCalledTimes(1);
  });
});

describe("where reads are repeated", () => {
  it("is the public client only, which reads and never writes, and not on top of the library's own repeats, which skip the function calls every page is made of", () => {
    expect(supabase).toContain("db: { schema: SITE.schema as \"public\", retry: false }");
  });

  it("covers the function calls every page is made of, which the library itself never repeats", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
    const fetched = vi.fn<typeof fetch>().mockResolvedValueOnce(answer(503)).mockResolvedValue(Response.json([{ slug: "yokohama-naka" }]));
    vi.stubGlobal("fetch", fetched);
    const { data, error } = await publicClient().rpc("list_regions");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect(error).toBeNull();
    expect(data).toEqual([{ slug: "yokohama-naka" }]);
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
