import { describe, expect, it, vi, afterEach } from "vitest";
import { filterTokenCharts, tokenCatalogue, type MarketCoin } from "@/lib/market";

afterEach(() => vi.unstubAllGlobals());
describe("Token chart catalogue", () => {
  it("discovers every listed token with no ceiling and publishes each batch", async () => {
    const rows = Array.from({ length: 3250 }, (_, i) => ({ id: `coin-${i}`, symbol: `t${i}`, name: `Token ${i}`, sparkline_in_7d: { price: [i + 1, i + 2] } }));
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      const path = new URL(url, "http://localhost").searchParams.get("path") ?? "";
      const page = Number(new URL(path, "https://api.coingecko.com").searchParams.get("page"));
      return { ok: true, json: async () => rows.slice((page - 1) * 250, page * 250) };
    });
    vi.stubGlobal("fetch", fetcher);
    vi.useFakeTimers();
    const batches: number[] = [];
    const request = tokenCatalogue((coins) => batches.push(coins.length));
    await vi.runAllTimersAsync();
    const coins = await request;
    vi.useRealTimers();
    expect(coins).toHaveLength(3250);
    expect(coins[3249]?.id).toBe("coin-3249");
    expect(coins[1999]?.sparkline_in_7d?.price).toEqual([2000, 2001]);
    expect(batches).toEqual([250, 500, 750, 1000, 1250, 1500, 1750, 2000, 2250, 2500, 2750, 3000, 3250]);
    // The fourteenth page comes back empty, which ends discovery.
    expect(fetcher).toHaveBeenCalledTimes(14);
  });
  it("retains the first 250 charts when a later provider batch fails", async () => {
    const rows = Array.from({ length: 250 }, (_, i) => ({ id: `partial-${i}`, sparkline_in_7d: { price: [10, 12] } }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true, json: async () => rows }).mockResolvedValue({ ok: false, status: 429 }));
    vi.useFakeTimers();
    const request = tokenCatalogue();
    await vi.runAllTimersAsync();
    const coins = await request;
    vi.useRealTimers();
    expect(coins).toHaveLength(250);
    expect(coins[249]?.sparkline_in_7d?.price).toEqual([10, 12]);
  });
  it("keeps all 3250 tokens in one view without pagination", () => {
    const coins = Array.from({ length: 3250 }, (_, i) => ({ id: `coin-${i}`, name: `Token ${i}`, symbol: `t${i}` } as MarketCoin));
    expect(filterTokenCharts(coins)).toHaveLength(3250);
    expect(filterTokenCharts(coins).at(-1)?.id).toBe("coin-3249");
    expect(filterTokenCharts(coins, "t3249")[0]?.id).toBe("coin-3249");
  });
});