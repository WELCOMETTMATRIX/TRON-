import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { placeOrder } from "@/lib/exchange/orders.functions";
import { bookStats, walkBook, type Book } from "@/lib/exchange/book";
import { amt, px } from "@/lib/exchange/format";
import type { MarketCoin } from "@/lib/market";

type Type = "market" | "limit" | "stop_loss" | "take_profit";
const TYPES: [Type, string][] = [["market", "Market"], ["limit", "Limit"], ["stop_loss", "Stop-Loss"], ["take_profit", "Take-Profit"]];

export function OrderForm({ coin, book, userId, usdtFree, assetFree, presetPrice }: {
  coin: MarketCoin; book: Book; userId: string | undefined; usdtFree: number; assetFree: number; presetPrice: number | null;
}) {
  const qc = useQueryClient();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [type, setType] = useState<Type>("market");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const s = bookStats(book);
  useEffect(() => { if (presetPrice) { setPrice(String(presetPrice)); if (type === "market") setType("limit"); } }, [presetPrice]); // eslint-disable-line react-hooks/exhaustive-deps
  const protective = type === "stop_loss" || type === "take_profit";
  const effSide = protective ? "sell" : side;
  const q = Number(qty) || 0;
  const p = Number(price) || 0;
  const walk = q > 0 ? walkBook(effSide, q, book) : null;
  const estPrice = type === "market" ? walk?.avgPrice ?? 0 : type === "limit" ? p : walkBook("sell", q || 1, book)?.avgPrice ?? s.bestBid;
  const notional = q * estPrice;
  const refForPct = effSide === "buy" ? (type === "limit" && p ? p : s.bestAsk) : 1;
  const setPct = (f: number) => {
    const max = effSide === "buy" ? (usdtFree / 1.001) / (refForPct || 1) : assetFree;
    setQty(String(Number((max * f).toPrecision(6))));
  };
  const submit = async () => {
    if (!userId) return;
    setBusy(true);
    try {
      const r = await placeOrder({ data: {
        assetId: coin.id, symbol: coin.symbol, refPrice: coin.current_price, venue: book.venue, side: effSide, type, qty: q,
        price: type === "limit" ? p : null, triggerPrice: protective ? p : null,
      } });
      if (r.status === "filled") toast.success(`${effSide === "buy" ? "Bought" : "Sold"} ${amt(q)} ${coin.symbol.toUpperCase()} at ${px(r.avg_fill_price)}`);
      else if (r.status === "rejected") toast.error(r.reason ?? "Order rejected");
      else toast.success("Order placed on the book");
      setQty("");
      await qc.invalidateQueries({ queryKey: ["account", userId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Order failed");
    } finally { setBusy(false); }
  };
  const invalid = q <= 0 || (type !== "market" && p <= 0) || (type === "market" && !walk) ||
    (effSide === "buy" ? notional * 1.001 > usdtFree : q > assetFree);
  return (
    <div className="space-y-3">
      {!protective && (
        <div className="grid grid-cols-2 rounded-xl bg-muted p-1">
          {(["buy", "sell"] as const).map((v) => (
            <button key={v} onClick={() => setSide(v)} className={`rounded-lg py-2 text-sm font-semibold capitalize transition ${side === v ? (v === "buy" ? "bg-up text-primary-foreground" : "bg-down text-primary-foreground") : "text-muted-foreground"}`}>{v}</button>
          ))}
        </div>
      )}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {TYPES.map(([v, l]) => (
          <button key={v} onClick={() => setType(v)} className={`shrink-0 rounded-full border px-3 py-1 text-xs ${type === v ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      {type !== "market" && (
        <label className="block">
          <span className="text-[11px] text-muted-foreground">{type === "limit" ? "Limit price (USDT)" : `Trigger when bid ${type === "stop_loss" ? "falls to" : "rises to"} (USDT)`}</span>
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={px(type === "limit" ? (side === "buy" ? s.bestBid : s.bestAsk) : s.bestBid)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 num text-sm outline-none focus:border-primary" />
        </label>
      )}
      <label className="block">
        <span className="text-[11px] text-muted-foreground">Amount ({coin.symbol.toUpperCase()})</span>
        <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0.00" className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 num text-sm outline-none focus:border-primary" />
      </label>
      <div className="grid grid-cols-4 gap-1.5">
        {[0.25, 0.5, 0.75, 1].map((f) => <button key={f} onClick={() => setPct(f)} className="rounded-lg bg-muted py-1.5 text-[11px] text-muted-foreground active:bg-accent">{f * 100}%</button>)}
      </div>
      <div className="space-y-1 text-[11px] text-muted-foreground num">
        <div className="flex justify-between"><span>Available</span><span>{effSide === "buy" ? `${amt(usdtFree)} USDT` : `${amt(assetFree)} ${coin.symbol.toUpperCase()}`}</span></div>
        <div className="flex justify-between"><span>{type === "market" ? "Est. avg fill (book walk)" : "Est. price"}</span><span>{estPrice ? px(estPrice) : q > 0 && type === "market" ? "Exceeds depth" : "—"}</span></div>
        <div className="flex justify-between"><span>Total · fee 0.1%</span><span>{notional ? `${amt(notional)} USDT · ${amt(notional * 0.001)}` : "—"}</span></div>
      </div>
      {userId ? (
        <button disabled={busy || invalid} onClick={submit} className={`w-full rounded-xl py-3 text-sm font-bold text-primary-foreground transition disabled:opacity-40 ${effSide === "buy" ? "bg-up" : "bg-down"}`}>
          {busy ? "Submitting…" : `${protective ? (type === "stop_loss" ? "Set Stop-Loss" : "Set Take-Profit") : `${type === "market" ? "Market" : "Limit"} ${effSide === "buy" ? "Buy" : "Sell"}`} ${coin.symbol.toUpperCase()}`}
        </button>
      ) : (
        <Link to="/auth" className="block w-full rounded-xl bg-gold py-3 text-center text-sm font-bold text-primary-foreground">Sign in to trade</Link>
      )}
    </div>
  );
}
