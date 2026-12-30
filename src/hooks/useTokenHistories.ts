import { useEffect, useRef, useState } from "react";
import { enrichHistory, type MarketCoin } from "@/lib/market";
import { validCandles, validPrices } from "@/lib/chart-safety";

/** Bulk catalogue supplies all closing charts; enrich visible panels with real OHLC. */
export function useTokenHistories(coins: MarketCoin[]) {
  const [histories, setHistories] = useState<Map<string, MarketCoin>>(new Map());
  const [processed, setProcessed] = useState(0);
  const latestCoins = useRef(coins);
  latestCoins.current = coins;
  const active = coins.length > 0;
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wake: (() => void) | undefined;
    const pause = (ms: number) => new Promise<void>((resolve) => {
      wake = resolve;
      timer = setTimeout(resolve, ms);
    });
    const attempted = new Map<string, number>();
    const run = async () => {
      setProcessed(0);
      while (!cancelled) {
        // Preserve bulk histories. Only enrich featured panels or repair genuinely
        // missing charts, including tokens discovered after the initial batch.
        const targets = latestCoins.current.filter((coin, index) => {
          const checked = attempted.get(coin.id);
          if (checked !== undefined && Date.now() - checked < 300_000) return false;
          return index < 3 || (validCandles(coin.ohlc_7d).length < 2 && validPrices(coin.sparkline_in_7d?.price).length < 2);
        }).slice(0, 12);
        if (!targets.length) { await pause(2200); continue; }
        const now = Date.now();
        targets.forEach((coin) => attempted.set(coin.id, now));
        let batch = targets;
        try { batch = await enrichHistory(targets, targets.length); }
        catch { /* Keep available history and continue the remaining assets. */ }
        if (cancelled) return;
        setHistories((previous) => {
          const next = new Map(previous);
          batch.forEach((coin) => {
            // A failed retry must never replace a full chart with an empty result.
            if (validCandles(coin.ohlc_7d).length > 1 || validPrices(coin.sparkline_in_7d?.price).length > 1) next.set(coin.id, coin);
          });
          return next;
        });
        setProcessed(attempted.size);
        // Small gap keeps the exchange feed well under its per-visitor limit.
        await pause(700);
      }
    };
    void run();
    return () => { cancelled = true; clearTimeout(timer); wake?.(); };
  }, [active]);
  return { histories, processed };
}
