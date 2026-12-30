import { useEffect, useRef, useState } from "react";
import type { Book, Level, Trade } from "@/lib/exchange/book";

type State = { book: Book | null; status: "loading" | "live" | "unavailable"; transport: "stream" | "poll" | null };

/** Live order book: Binance streams over WebSocket; other venues are re-read every 1.5s through the server. */
export function useOrderBook(symbol: string | undefined, refPrice: number | undefined) {
  const [state, setState] = useState<State>({ book: null, status: "loading", transport: null });
  const refRef = useRef(refPrice);
  refRef.current = refPrice;
  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState({ book: null, status: "loading", transport: null });
    const load = async (venue?: string) => {
      const qs = new URLSearchParams({ symbol: symbol.toLowerCase() });
      if (refRef.current) qs.set("ref", String(refRef.current));
      if (venue) qs.set("venue", venue);
      const r = await fetch(`/api/public/book?${qs}`);
      if (!r.ok) return null;
      return ((await r.json()) as { book: Book | null }).book;
    };
    const poll = async (venue: string) => {
      if (cancelled) return;
      try { const b = await load(venue); if (b && !cancelled) setState({ book: b, status: "live", transport: "poll" }); } catch { /* retry */ }
      timer = setTimeout(() => void poll(venue), 1500);
    };
    void (async () => {
      let first: Book | null = null;
      try { first = await load(); } catch { /* handled below */ }
      if (cancelled) return;
      if (!first) { setState({ book: null, status: "unavailable", transport: null }); return; }
      setState({ book: first, status: "live", transport: first.venue === "binance" ? "stream" : "poll" });
      if (first.venue !== "binance") { timer = setTimeout(() => void poll(first!.venue), 1500); return; }
      const s = first.pair.toLowerCase();
      ws = new WebSocket(`wss://data-stream.binance.vision/stream?streams=${s}@depth20@100ms/${s}@trade`);
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data as string) as { stream: string; data: any };
        setState((prev) => {
          if (!prev.book) return prev;
          if (msg.stream.endsWith("@trade")) {
            const t: Trade = { id: String(msg.data.t), price: Number(msg.data.p), qty: Number(msg.data.q), side: msg.data.m ? "sell" : "buy", time: msg.data.T };
            return { ...prev, book: { ...prev.book, trades: [t, ...prev.book.trades].slice(0, 80), at: Date.now() } };
          }
          const map = (rows: string[][]): Level[] => rows.map(([p, q]) => [Number(p), Number(q)] as Level).filter(([, q]) => q > 0);
          return { ...prev, book: { ...prev.book, bids: map(msg.data.bids), asks: map(msg.data.asks), at: Date.now() } };
        });
      };
      ws.onerror = () => { ws?.close(); };
      ws.onclose = () => { if (!cancelled) { ws = null; void poll("binance"); } };
    })();
    return () => { cancelled = true; if (timer) clearTimeout(timer); if (ws) { ws.onclose = null; ws.close(); } };
  }, [symbol]);
  return state;
}
