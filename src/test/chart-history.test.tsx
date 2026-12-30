import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MarketCoin } from "@/lib/market";

const { enrich } = vi.hoisted(() => ({ enrich: vi.fn() }));
vi.mock("@/lib/market", () => ({ enrichHistory: enrich }));
import { useTokenHistories } from "@/hooks/useTokenHistories";

const coin = (id: string, prices: number[] = []): MarketCoin => ({
  id, name: id, symbol: id, image: "", current_price: 12,
  market_cap: 100, market_cap_rank: 1, total_volume: 20,
  fully_diluted_valuation: null, high_24h: null, low_24h: null,
  circulating_supply: null, total_supply: null, max_supply: null,
  ath: null, ath_change_percentage: null,
  price_change_percentage_1h_in_currency: null,
  price_change_percentage_24h_in_currency: null,
  price_change_percentage_7d_in_currency: null,
  sparkline_in_7d: { price: prices },
});
afterEach(() => { vi.useRealTimers(); enrich.mockReset(); });

describe("missing full chart histories", () => {
  it("repairs a missing chart beyond the eight featured assets and newly discovered charts", async () => {
    vi.useFakeTimers();
    enrich.mockImplementation(async (coins: MarketCoin[]) => coins.map(c => ({ ...c, sparkline_in_7d: { price: [10, 11, 12] } })));
    const featured = Array.from({ length: 8 }, (_, i) => coin(`featured-${i}`, [10, 12]));
    const { result, rerender, unmount } = renderHook(({ coins }) => useTokenHistories(coins), { initialProps: { coins: [...featured, coin("missing")] } });
    await act(async () => { await vi.advanceTimersByTimeAsync(8 * 2200); });
    expect(result.current.histories.get("missing")?.sparkline_in_7d?.price).toEqual([10, 11, 12]);
    rerender({ coins: [...featured, coin("missing"), coin("newly-discovered")] });
    await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
    expect(result.current.histories.get("newly-discovered")?.sparkline_in_7d?.price).toEqual([10, 11, 12]);
    unmount();
  });

  it("does not invent a chart when the provider has no history", async () => {
    vi.useFakeTimers();
    enrich.mockImplementation(async (coins: MarketCoin[]) => coins);
    const { result, unmount } = renderHook(() => useTokenHistories([coin("unavailable")]));
    await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
    expect(result.current.histories.has("unavailable")).toBe(false);
    expect(enrich).toHaveBeenCalledTimes(1);
    unmount();
  });
});