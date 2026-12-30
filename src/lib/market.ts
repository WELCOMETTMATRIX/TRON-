/**
 * Free public market data (CoinGecko, no key). All requests go through one
 * shared throttle so the home page, token pages and the token swarm never
 * exceed the free-tier rate limit together.
 */
export type MarketCoin = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number | null;
  fully_diluted_valuation: number | null;
  total_volume: number;
  high_24h: number | null;
  low_24h: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  ath: number | null;
  ath_change_percentage: number | null;
  atl?: number | null;
  atl_change_percentage?: number | null;
  price_change_percentage_1h_in_currency: number | null;
  price_change_percentage_24h_in_currency: number | null;
  price_change_percentage_7d_in_currency: number | null;
  sparkline_in_7d?: { price: number[] } | undefined;
  /** Real 7-day 4h OHLC candles (Binance public klines) when available. */
  ohlc_7d?: { o: number; h: number; l: number; c: number }[] | undefined;
  last_updated?: string;
};

const BASE = "https://api.coingecko.com/api/v3";
const MIN_GAP_MS = 2200;
let chain: Promise<unknown> = Promise.resolve();
let last = 0;

/** Serialised, spaced, retrying fetch against CoinGecko. */
export function gecko<T>(path: string, retries = 3): Promise<T> {
  const run = async (): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      const wait = Math.max(0, last + MIN_GAP_MS - Date.now());
      if (wait) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      let res: Response;
      try {
        res = await fetch(`/api/public/market?path=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(15_000) });
      } catch (err) {
        // A 429 arrives without CORS headers and surfaces as a network error.
        if (attempt >= retries) throw new Error("market feed rate-limited");
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      if (res.ok) return (await res.json()) as T;
      if (attempt >= retries || (res.status !== 429 && res.status < 500)) throw new Error(`market feed ${res.status}`);
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
    }
  };
  const p = chain.then(run, run);
  chain = p.catch(() => undefined);
  return p;
}

export const marketsPath = (opts: { page?: number; perPage?: number; category?: string | undefined } = {}) =>
  `/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${opts.perPage ?? 100}&page=${opts.page ?? 1}&sparkline=true&price_change_percentage=1h,24h,7d${opts.category ? `&category=${opts.category}` : ""}`;

/** CoinGecko ecosystem category per EVM / native chain id. */
export const CHAIN_CATEGORY: Record<number, string> = {
  1: "ethereum-ecosystem",
  56: "binance-smart-chain",
  137: "polygon-ecosystem",
  42161: "arbitrum-ecosystem",
  10: "optimism-ecosystem",
  8453: "base-ecosystem",
  43114: "avalanche-ecosystem",
  250: "fantom-ecosystem",
  100: "xdai-ecosystem",
  324: "zksync-ecosystem",
  59144: "linea-ecosystem",
  534352: "scroll-ecosystem",
  5000: "mantle-ecosystem",
  81457: "blast-ecosystem",
  25: "cronos-ecosystem",
  1284: "moonbeam-ecosystem",
  42220: "celo-ecosystem",
};

export const usd = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: a < 1 ? 6 : 2 })}`;
};
export const price = (n: number | null | undefined) =>
  n == null ? "—" : `$${n.toLocaleString(undefined, { maximumFractionDigits: n < 0.01 ? 8 : n < 2 ? 4 : 2 })}`;
export const pctf = (n: number | null | undefined) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);
export const qty = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(n);

type PaprikaTicker = {
  id: string; name: string; symbol: string; rank: number; circulating_supply: number | null; total_supply: number | null; max_supply: number | null; last_updated: string;
  quotes: { USD: { price: number; volume_24h: number; market_cap: number; percent_change_1h: number; percent_change_24h: number; percent_change_7d: number; ath_price: number | null; percent_from_price_ath: number | null } };
};

/** CoinPaprika (free, no key, CORS-enabled) mapped onto the CoinGecko market shape. */
export async function paprikaMarkets(limit = 250): Promise<MarketCoin[]> {
  const res = await fetch(`https://api.coinpaprika.com/v1/tickers?quotes=USD`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`paprika ${res.status}`);
  const rows = (await res.json()) as PaprikaTicker[];
  return rows
    .filter((t) => t.rank > 0 && t.quotes?.USD)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((t) => {
      const q = t.quotes.USD;
      return {
        id: t.id,
        symbol: t.symbol.toLowerCase(),
        name: t.name,
        image: `https://static.coinpaprika.com/coin/${t.id}/logo.png`,
        current_price: q.price,
        market_cap: q.market_cap,
        market_cap_rank: t.rank,
        fully_diluted_valuation: t.max_supply ? t.max_supply * q.price : null,
        total_volume: q.volume_24h,
        high_24h: null,
        low_24h: null,
        circulating_supply: t.circulating_supply,
        total_supply: t.total_supply,
        max_supply: t.max_supply || null,
        ath: q.ath_price,
        ath_change_percentage: q.percent_from_price_ath,
        price_change_percentage_1h_in_currency: q.percent_change_1h,
        price_change_percentage_24h_in_currency: q.percent_change_24h,
        price_change_percentage_7d_in_currency: q.percent_change_7d,
        last_updated: t.last_updated,
      } satisfies MarketCoin;
    });
}

const STABLE = new Set(["usdt", "usdc", "dai", "usde", "fdusd", "usds", "tusd", "pyusd", "busd", "usd1"]);
const BINANCE = "https://data-api.binance.vision/api/v3/klines";
/** Pages per discovery pass; passes continue until the provider runs out of listings. */
export const MARKET_PAGE_BATCH = 400;
let discoveryPage = 1;

/** Publish each history-bearing batch immediately; a later failure must not erase charts. */
export async function tokenCatalogue(onBatch?: (coins: MarketCoin[]) => void, maxCoins = Number.POSITIVE_INFINITY): Promise<MarketCoin[]> {
  const coins = new Map<string, MarketCoin>();
  for (let batch = 0; batch < MARKET_PAGE_BATCH && coins.size < maxCoins; batch++) {
    const page = discoveryPage;
    try {
      const rows = await gecko<MarketCoin[]>(marketsPath({ perPage: 250, page }), 0);
      if (!Array.isArray(rows) || !rows.length) { discoveryPage = 1; break; }
      rows.forEach((coin) => {
        if (coins.size < maxCoins) coins.set(coin.id, coin);
      });
      onBatch?.([...coins.values()]);
      if (coins.size >= maxCoins || rows.length < 250) { discoveryPage = 1; break; }
      discoveryPage++;
    } catch { break; }
  }
  if (coins.size) return [...coins.values()];
  const fallback = await paprikaMarkets(Number.POSITIVE_INFINITY);
  onBatch?.(fallback);
  return fallback;
}

export function filterTokenCharts(coins: MarketCoin[], search = ""): MarketCoin[] {
  const query = search.trim().toLowerCase();
  return coins.filter((coin) => !query || `${coin.name} ${coin.symbol} ${coin.id}`.toLowerCase().includes(query));
}

const historyCache = new Map<string, { at: number; data: Pick<MarketCoin, "sparkline_in_7d" | "ohlc_7d"> }>();
let nextPaprikaHistory = 0;
let paprikaBlockedUntil = 0;

/**
 * Fills real 7-day history from Binance public klines (free, CORS, no key):
 * hourly closes for the sparkline and 4h OHLC for candlestick charts.
 * Coins without a USDT pair keep whatever history they already had.
 */
export async function enrichHistory(coins: MarketCoin[], max = 45): Promise<MarketCoin[]> {
  const targets = coins.slice(0, max);
  const pull = async (sym: string, interval: string, limit: number) => {
    const r = await fetch(`${BINANCE}?symbol=${sym.toUpperCase()}USDT&interval=${interval}&limit=${limit}`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as [number, string, string, string, string][];
  };
  const results = new Map<string, Pick<MarketCoin, "sparkline_in_7d" | "ohlc_7d">>();
  const paprikaHistory = async (c: MarketCoin) => {
    if (Date.now() < nextPaprikaHistory || Date.now() < paprikaBlockedUntil) return;
    nextPaprikaHistory = Date.now() + 65_000;
    const response = await fetch(`https://api.coinpaprika.com/v1/tickers/${encodeURIComponent(c.id)}/historical?start=${new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)}&interval=24h`, { signal: AbortSignal.timeout(10_000) });
    if (response.status === 402 || response.status === 429) { paprikaBlockedUntil = Date.now() + 3600_000; return; }
    if (!response.ok) return;
    const rows = await response.json() as { price: number }[];
    const prices = rows.map((row) => row.price).filter((p) => Number.isFinite(p) && p > 0);
    if (prices.length > 1) {
      const data = { sparkline_in_7d: { price: prices } };
      results.set(c.id, data); historyCache.set(c.id, { at: Date.now(), data });
    }
  };
  for (let i = 0; i < targets.length; i += 6) {
    await Promise.all(targets.slice(i, i + 6).map(async (c) => {
      const cached = historyCache.get(c.id);
      if (cached && Date.now() - cached.at < 300_000) { results.set(c.id, cached.data); return; }
      const paprikaId = c.id.startsWith(`${c.symbol}-`);
      try {
        if (STABLE.has(c.symbol)) { if (paprikaId) await paprikaHistory(c); return; }
        let h4: [number, string, string, string, string][];
        try {
          h4 = await pull(c.symbol, "4h", 42);
        } catch {
          // Paprika-listed assets fall back to their identity-keyed daily history.
          if (paprikaId) { await paprikaHistory(c); return; }
          // Identity-keyed public OHLC remains usable when an exchange blocks browser access.
          const rows = await gecko<[number, number, number, number, number][]>(`/coins/${encodeURIComponent(c.id)}/ohlc?vs_currency=usd&days=7`, 0);
          const valid = rows.filter((row) => row.slice(1).every((value) => Number.isFinite(value) && value > 0));
          if (valid.length < 2) return;
          const data = { sparkline_in_7d: c.sparkline_in_7d ?? { price: valid.map((row) => row[4]) }, ohlc_7d: valid.map((row) => ({ o: row[1], h: row[2], l: row[3], c: row[4] })) };
          results.set(c.id, data); historyCache.set(c.id, { at: Date.now(), data }); return;
        }
        const closes = h4.map((k) => Number(k[4]));
        // Guard against a same-ticker different asset: last close must be within 15% of quoted price.
        const lastClose = closes.at(-1);
        if (!lastClose || Math.abs(lastClose / c.current_price - 1) > 0.15) { if (paprikaId) await paprikaHistory(c); return; }
        const data = {
          sparkline_in_7d: c.sparkline_in_7d?.price?.length ? c.sparkline_in_7d : { price: closes },
          ohlc_7d: h4.map((k) => ({ o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]) })),
        };
        results.set(c.id, data);
        historyCache.set(c.id, { at: Date.now(), data });
      } catch { /* no USDT pair — keep existing data */ }
    }));
  }
  return coins.map((c) => ({ ...c, ...(results.get(c.id) ?? {}) }));
}

/** Top markets: CoinGecko first, CoinPaprika as automatic fallback, then real candle history. */
export async function topMarkets(perPage: number): Promise<MarketCoin[]> {
  let coins: MarketCoin[];
  try {
    coins = await gecko<MarketCoin[]>(marketsPath({ perPage }), 1);
  } catch {
    coins = await paprikaMarkets(perPage);
  }
  return coins;
}
