import { useQuery, useQueryClient } from "@tanstack/react-query";
import { tokenCatalogue, type MarketCoin } from "@/lib/market";

export const CATALOGUE_KEY = ["token-catalogue", "shared"] as const;

/** Shared live catalogue (2,000+ assets); each page batch is published as soon as it arrives. */
export function useCatalogue() {
  const qc = useQueryClient();
  const merge = (fresh: MarketCoin[]) => {
    const prev = qc.getQueryData<MarketCoin[]>(CATALOGUE_KEY) ?? [];
    const byId = new Map(prev.map((c) => [c.id, c]));
    fresh.forEach((c) => byId.set(c.id, { ...byId.get(c.id), ...c, ohlc_7d: c.ohlc_7d ?? byId.get(c.id)?.ohlc_7d }));
    return [...byId.values()].sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9));
  };
  return useQuery({
    queryKey: CATALOGUE_KEY,
    queryFn: async () => merge(await tokenCatalogue((batch) => qc.setQueryData(CATALOGUE_KEY, merge(batch)))),
    staleTime: 120_000,
    refetchInterval: 180_000,
    refetchOnWindowFocus: false,
  });
}
