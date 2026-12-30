/**
 * Live public order books and trades from real spot venues (no keys). Used by the
 * browser (through /api/public/book) and by the server matching engine, so the
 * book a trader sees is the same book their orders execute against.
 */
export type Level = [price: number, qty: number];
export type Trade = { id: string; price: number; qty: number; side: "buy" | "sell"; time: number };
export type Book = { venue: Venue; pair: string; bids: Level[]; asks: Level[]; trades: Trade[]; at: number };
export const VENUES = ["binance", "okx", "kucoin", "gate", "mexc"] as const;
export type Venue = (typeof VENUES)[number];

const num = (v: unknown) => Number(v);
const lvls = (rows: unknown): Level[] =>
  Array.isArray(rows) ? rows.map((r) => [num((r as unknown[])[0]), num((r as unknown[])[1])] as Level).filter(([p, q]) => p > 0 && q > 0) : [];
const get = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<any>;
};

const SYMBOL = /^[a-z0-9]{1,20}$/;

export async function fetchVenueBook(venue: Venue, symbol: string): Promise<Book | null> {
  const s = symbol.toLowerCase();
  if (!SYMBOL.test(s)) return null;
  const U = s.toUpperCase();
  try {
    if (venue === "binance") {
      const pair = `${U}USDT`;
      const [d, t] = await Promise.all([
        get(`https://data-api.binance.vision/api/v3/depth?symbol=${pair}&limit=50`),
        get(`https://data-api.binance.vision/api/v3/trades?symbol=${pair}&limit=60`),
      ]);
      return { venue, pair, bids: lvls(d.bids), asks: lvls(d.asks), at: Date.now(),
        trades: (t as any[]).map((x) => ({ id: String(x.id), price: num(x.price), qty: num(x.qty), side: (x.isBuyerMaker ? "sell" : "buy") as Trade["side"], time: x.time })).reverse() };
    }
    if (venue === "okx") {
      const pair = `${U}-USDT`;
      const [d, t] = await Promise.all([
        get(`https://www.okx.com/api/v5/market/books?instId=${pair}&sz=50`),
        get(`https://www.okx.com/api/v5/market/trades?instId=${pair}&limit=60`),
      ]);
      if (d.code !== "0" || !d.data?.[0]) return null;
      return { venue, pair, bids: lvls(d.data[0].bids), asks: lvls(d.data[0].asks), at: Date.now(),
        trades: (t.data ?? []).map((x: any) => ({ id: String(x.tradeId), price: num(x.px), qty: num(x.sz), side: x.side, time: num(x.ts) })) };
    }
    if (venue === "kucoin") {
      const pair = `${U}-USDT`;
      const [d, t] = await Promise.all([
        get(`https://api.kucoin.com/api/v1/market/orderbook/level2_100?symbol=${pair}`),
        get(`https://api.kucoin.com/api/v1/market/histories?symbol=${pair}`),
      ]);
      if (!d.data?.bids) return null;
      return { venue, pair, bids: lvls(d.data.bids).slice(0, 50), asks: lvls(d.data.asks).slice(0, 50), at: Date.now(),
        trades: (t.data ?? []).map((x: any) => ({ id: String(x.sequence), price: num(x.price), qty: num(x.size), side: x.side, time: Math.floor(num(x.time) / 1e6) })).reverse() };
    }
    if (venue === "gate") {
      const pair = `${U}_USDT`;
      const [d, t] = await Promise.all([
        get(`https://api.gateio.ws/api/v4/spot/order_book?currency_pair=${pair}&limit=50`),
        get(`https://api.gateio.ws/api/v4/spot/trades?currency_pair=${pair}&limit=60`),
      ]);
      return { venue, pair, bids: lvls(d.bids), asks: lvls(d.asks), at: Date.now(),
        trades: (t as any[]).map((x) => ({ id: String(x.id), price: num(x.price), qty: num(x.amount), side: x.side, time: num(x.create_time_ms) })) };
    }
    const pair = `${U}USDT`;
    const [d, t] = await Promise.all([
      get(`https://api.mexc.com/api/v3/depth?symbol=${pair}&limit=50`),
      get(`https://api.mexc.com/api/v3/trades?symbol=${pair}&limit=60`),
    ]);
    return { venue, pair, bids: lvls(d.bids), asks: lvls(d.asks), at: Date.now(),
      trades: (t as any[]).map((x, i) => ({ id: `${x.time}-${i}`, price: num(x.price), qty: num(x.qty), side: (x.isBuyerMaker ? "sell" : "buy") as Trade["side"], time: x.time })) };
  } catch {
    return null;
  }
}

export const mid = (b: Pick<Book, "bids" | "asks">) => {
  const bid = b.bids[0]?.[0];
  const ask = b.asks[0]?.[0];
  return bid && ask ? (bid + ask) / 2 : bid ?? ask ?? 0;
};

/** A ticker can belong to a different asset on another venue; require the book mid to sit near the reference price. */
export const matchesReference = (b: Book, ref?: number | null) =>
  b.bids.length > 0 && b.asks.length > 0 && (!ref || Math.abs(mid(b) / ref - 1) <= 0.15);

/** First venue with a live two-sided book for this asset. */
export async function resolveBook(symbol: string, ref?: number | null, preferred?: Venue): Promise<Book | null> {
  const order = preferred ? [preferred, ...VENUES.filter((v) => v !== preferred)] : [...VENUES];
  for (const venue of order) {
    const book = await fetchVenueBook(venue, symbol);
    if (book && matchesReference(book, ref)) return book;
  }
  return null;
}

export type BookStats = { bestBid: number; bestAsk: number; spread: number; spreadPct: number; bidDepth: number; askDepth: number; pressure: number };
/** Spread, notional depth of each side and buy pressure (bid share of visible notional, 0..1). */
export function bookStats(b: Pick<Book, "bids" | "asks">): BookStats {
  const bestBid = b.bids[0]?.[0] ?? 0;
  const bestAsk = b.asks[0]?.[0] ?? 0;
  const bidDepth = b.bids.reduce((a, [p, q]) => a + p * q, 0);
  const askDepth = b.asks.reduce((a, [p, q]) => a + p * q, 0);
  const spread = bestBid && bestAsk ? bestAsk - bestBid : 0;
  return { bestBid, bestAsk, spread, spreadPct: bestAsk ? (spread / bestAsk) * 100 : 0, bidDepth, askDepth, pressure: bidDepth + askDepth ? bidDepth / (bidDepth + askDepth) : 0.5 };
}

/** Walks the opposite side of the book. Returns null when visible depth cannot fill the full size. */
export function walkBook(side: "buy" | "sell", qty: number, b: Pick<Book, "bids" | "asks">): { avgPrice: number; worstPrice: number } | null {
  const levels = side === "buy" ? b.asks : b.bids;
  let left = qty;
  let cost = 0;
  let worst = 0;
  for (const [p, q] of levels) {
    const take = Math.min(left, q);
    cost += take * p;
    left -= take;
    worst = p;
    if (left <= 1e-12) return { avgPrice: cost / qty, worstPrice: worst };
  }
  return null;
}

export type OpenOrder = { side: "buy" | "sell"; type: "market" | "limit" | "stop_loss" | "take_profit"; qty: number; price: number | null; trigger_price: number | null };
/** Decides whether a resting order executes against the current book, and at what price. */
export function evaluateOrder(o: OpenOrder, b: Pick<Book, "bids" | "asks">): number | null {
  const bestBid = b.bids[0]?.[0];
  const bestAsk = b.asks[0]?.[0];
  if (o.type === "market") return walkBook(o.side, o.qty, b)?.avgPrice ?? null;
  if (o.type === "limit" && o.price) {
    if (o.side === "buy") {
      if (!bestAsk || bestAsk > o.price) return null;
      const avail = b.asks.filter(([p]) => p <= o.price!).reduce((a, [, q]) => a + q, 0);
      return avail >= o.qty ? Math.min(o.price, walkBook("buy", o.qty, b)?.avgPrice ?? o.price) : null;
    }
    if (!bestBid || bestBid < o.price) return null;
    const avail = b.bids.filter(([p]) => p >= o.price!).reduce((a, [, q]) => a + q, 0);
    return avail >= o.qty ? Math.max(o.price, walkBook("sell", o.qty, b)?.avgPrice ?? o.price) : null;
  }
  if (!o.trigger_price || !bestBid) return null;
  const triggered = o.type === "stop_loss" ? bestBid <= o.trigger_price : bestBid >= o.trigger_price;
  return triggered ? walkBook("sell", o.qty, b)?.avgPrice ?? null : null;
}
