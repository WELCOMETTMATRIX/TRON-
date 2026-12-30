import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { cancelOrder } from "@/lib/exchange/orders.functions";
import { amt, chg, px } from "@/lib/exchange/format";
import type { Fill, Holding, Order } from "@/hooks/useAccount";

const TYPE: Record<string, string> = { market: "Market", limit: "Limit", stop_loss: "Stop-Loss", take_profit: "Take-Profit" };

export function OrdersPanel({ orders, fills, holdings, prices, assetId }: {
  orders: Order[]; fills: Fill[]; holdings: Holding[]; prices: Map<string, number>; assetId?: string;
}) {
  const [tab, setTab] = useState<"open" | "positions" | "history">("open");
  const scope = <T extends { asset_id: string }>(r: T[]) => (assetId ? r.filter((x) => x.asset_id === assetId) : r);
  const open = scope(orders).filter((o) => o.status === "open");
  const pos = scope(holdings);
  const hist = scope(orders).filter((o) => o.status !== "open");
  const fillByOrder = new Map(fills.map((f) => [f.order_id, f]));
  return (
    <div>
      <div className="mb-3 flex gap-4 border-b border-border text-sm">
        {([["open", `Open (${open.length})`], ["positions", `Positions (${pos.length})`], ["history", "History"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 pb-2 ${tab === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      {tab === "open" && (open.length ? open.map((o) => (
        <div key={o.id} className="flex items-center justify-between border-b border-border py-2.5 text-xs">
          <div>
            <div className="font-semibold"><span className={o.side === "buy" ? "text-up" : "text-down"}>{o.side.toUpperCase()}</span> {o.symbol.toUpperCase()} · {TYPE[o.type]}</div>
            <div className="num text-muted-foreground">{amt(Number(o.qty))} @ {px(Number(o.price ?? o.trigger_price))} · {o.venue}</div>
          </div>
          <button onClick={() => cancelOrder({ data: { orderId: o.id } }).then(() => toast.success("Order cancelled")).catch((e: Error) => toast.error(e.message))} className="rounded-lg border border-border px-3 py-1.5 text-muted-foreground">Cancel</button>
        </div>
      )) : <Empty text="No open orders" />)}
      {tab === "positions" && (pos.length ? pos.map((h) => {
        const last = prices.get(h.asset_id) ?? 0;
        const pnl = (last - Number(h.avg_price)) * Number(h.qty);
        const pct = Number(h.avg_price) ? (last / Number(h.avg_price) - 1) * 100 : 0;
        return (
          <Link key={h.asset_id} to="/trade/$id" params={{ id: h.asset_id }} className="flex items-center justify-between border-b border-border py-2.5 text-xs">
            <div>
              <div className="font-semibold">{h.symbol.toUpperCase()} <span className="num font-normal text-muted-foreground">{amt(Number(h.qty))}{Number(h.locked) > 0 ? ` · ${amt(Number(h.locked))} in orders` : ""}</span></div>
              <div className="num text-muted-foreground">Entry {px(Number(h.avg_price))} · Mark {px(last)}</div>
            </div>
            <div className={`num text-right ${pnl >= 0 ? "text-up" : "text-down"}`}><div>{pnl >= 0 ? "+" : ""}{amt(pnl)} USDT</div><div>{chg(pct)}</div></div>
          </Link>
        );
      }) : <Empty text="No positions" />)}
      {tab === "history" && (hist.length ? hist.slice(0, 60).map((o) => {
        const f = fillByOrder.get(o.id);
        return (
          <div key={o.id} className="flex items-center justify-between border-b border-border py-2.5 text-xs">
            <div>
              <div className="font-semibold"><span className={o.side === "buy" ? "text-up" : "text-down"}>{o.side.toUpperCase()}</span> {o.symbol.toUpperCase()} · {TYPE[o.type]}</div>
              <div className="text-muted-foreground">{new Date(o.filled_at ?? o.created_at).toLocaleString()}{o.reason ? ` · ${o.reason}` : ""}</div>
            </div>
            <div className="num text-right">
              <div className={o.status === "filled" ? "" : "text-muted-foreground"}>{o.status === "filled" ? `${amt(Number(o.qty))} @ ${px(Number(o.avg_fill_price))}` : o.status}</div>
              {f && <div className="text-muted-foreground">fee {amt(Number(f.fee))}</div>}
            </div>
          </div>
        );
      }) : <Empty text="No trade history" />)}
    </div>
  );
}
const Empty = ({ text }: { text: string }) => <p className="py-8 text-center text-xs text-muted-foreground">{text}</p>;
