import { bookStats, type Book } from "@/lib/exchange/book";
import { amt, px } from "@/lib/exchange/format";

const ROWS = 12;
export function OrderBookView({ book, onPrice }: { book: Book; onPrice?: (p: number) => void }) {
  const s = bookStats(book);
  const asks = book.asks.slice(0, ROWS);
  const bids = book.bids.slice(0, ROWS);
  const cum = (rows: [number, number][]) => { let t = 0; return rows.map(([p, q]) => (t += p * q)); };
  const askCum = cum(asks); const bidCum = cum(bids);
  const max = Math.max(askCum.at(-1) ?? 0, bidCum.at(-1) ?? 0, 1);
  const Row = ({ p, q, c, side }: { p: number; q: number; c: number; side: "bid" | "ask" }) => (
    <button type="button" onClick={() => onPrice?.(p)} className="relative grid w-full grid-cols-3 py-[3px] text-right text-[11.5px] num active:bg-accent">
      <span className={`absolute inset-y-0 right-0 ${side === "bid" ? "bg-up-soft" : "bg-down-soft"}`} style={{ width: `${(c / max) * 100}%` }} />
      <span className={`relative text-left ${side === "bid" ? "text-up" : "text-down"}`}>{px(p)}</span>
      <span className="relative truncate pl-1">{amt(q)}</span>
      <span className="relative truncate pl-1 text-muted-foreground">{(p * q).toFixed(p * q >= 100 ? 0 : 2)}</span>
    </button>
  );
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-[11px]">
        <span className="num text-up">{(s.pressure * 100).toFixed(0)}% B</span>
        <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-down">
          <div className="h-full bg-up transition-all duration-300" style={{ width: `${s.pressure * 100}%` }} />
        </div>
        <span className="num text-down">{((1 - s.pressure) * 100).toFixed(0)}% S</span>
      </div>
      <div className="grid grid-cols-3 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>Price</span><span className="text-right">Qty</span><span className="text-right">USDT</span>
      </div>
      <div className="flex flex-col-reverse">{asks.map(([p, q], i) => <Row key={`a${p}`} p={p} q={q} c={askCum[i] ?? 0} side="ask" />)}</div>
      <div className="my-1.5 flex items-baseline justify-between rounded-lg bg-muted px-2 py-1.5">
        <span className="num text-base font-semibold">{px((s.bestBid + s.bestAsk) / 2)}</span>
        <span className="num text-[10px] text-muted-foreground">Spread {px(s.spread)} · {s.spreadPct.toFixed(3)}%</span>
      </div>
      <div>{bids.map(([p, q], i) => <Row key={`b${p}`} p={p} q={q} c={bidCum[i] ?? 0} side="bid" />)}</div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-muted-foreground num">
        <span>Bid depth ${amt(s.bidDepth)}</span><span className="text-right">Ask depth ${amt(s.askDepth)}</span>
      </div>
    </div>
  );
}

export function TradesView({ book }: { book: Book }) {
  return (
    <div>
      <div className="grid grid-cols-3 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>Price</span><span className="text-right">Qty</span><span className="text-right">Time</span>
      </div>
      {book.trades.slice(0, 40).map((t) => (
        <div key={t.id} className={`grid grid-cols-3 py-[3px] text-[11.5px] num ${t.side === "buy" ? "flash-up" : "flash-down"}`}>
          <span className={t.side === "buy" ? "text-up" : "text-down"}>{px(t.price)}</span>
          <span className="text-right">{amt(t.qty)}</span>
          <span className="text-right text-muted-foreground">{new Date(t.time).toLocaleTimeString([], { hour12: false })}</span>
        </div>
      ))}
    </div>
  );
}
