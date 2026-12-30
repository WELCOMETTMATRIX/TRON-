import type { Candle } from '@/components/Scene3DCandles';
import type { Book } from './book';

export type TimedCandle = Candle & { time: number; volume: number };
export type ChartInterval = '1h' | '4h' | '1d';
export const INTERVAL_MS: Record<ChartInterval, number> = { '1h': 3600000, '4h': 14400000, '1d': 86400000 };

/** Read the actual selected venue; never substitute a same-symbol venue's candles. */
export async function exchangeCandles(book: Book, interval: ChartInterval): Promise<TimedCandle[]> {
  const limit = 120;
  const now = Date.now();
  let url: string;
  switch (book.venue) {
    case 'binance': url = `https://data-api.binance.vision/api/v3/klines?symbol=${book.pair}&interval=${interval}&limit=${limit}`; break;
    case 'mexc': url = `https://api.mexc.com/api/v3/klines?symbol=${book.pair}&interval=${interval}&limit=${limit}`; break;
    case 'okx': url = `https://www.okx.com/api/v5/market/candles?instId=${book.pair}&bar=${interval === '1d' ? '1Dutc' : interval === '4h' ? '4H' : '1H'}&limit=${limit}`; break;
    case 'gate': url = `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${book.pair}&interval=${interval}&limit=${limit}`; break;
    case 'kucoin': url = `https://api.kucoin.com/api/v1/market/candles?symbol=${book.pair}&type=${interval === '1d' ? '1day' : interval === '4h' ? '4hour' : '1hour'}&startAt=${Math.floor((now - limit * INTERVAL_MS[interval]) / 1000)}&endAt=${Math.floor(now / 1000)}`; break;
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error('Exchange candle feed unavailable');
  const json: unknown = await res.json();
  const rows = Array.isArray(json) ? json : json && typeof json === 'object' && 'data' in json ? json.data : null;
  if (!Array.isArray(rows)) throw new Error('No exchange candle history');
  return rows.flatMap((row: unknown) => {
    if (!Array.isArray(row)) return [];
    const n = (i: number) => Number(row[i]);
    const candle: TimedCandle = book.venue === 'gate'
      ? { time: n(0) * 1000, o: n(5), h: n(3), l: n(4), c: n(2), volume: n(6) }
      : book.venue === 'kucoin'
        ? { time: n(0) * 1000, o: n(1), c: n(2), h: n(3), l: n(4), volume: n(5) }
        : { time: n(0), o: n(1), h: n(2), l: n(3), c: n(4), volume: n(5) };
    return Number.isFinite(candle.time) && [candle.o, candle.h, candle.l, candle.c].every(v => Number.isFinite(v) && v > 0) && candle.h >= Math.max(candle.o, candle.c) && candle.l <= Math.min(candle.o, candle.c) ? [candle] : [];
  }).sort((a, b) => a.time - b.time).slice(-limit);
}