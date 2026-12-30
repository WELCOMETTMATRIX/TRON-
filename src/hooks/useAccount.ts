import { useEffect, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { syncMyOrders } from "@/lib/exchange/orders.functions";
import { getPaperState, subscribePaper } from "@/lib/exchange/paper";
import type { Tables } from "@/integrations/supabase/types";

export type Order = Tables<"orders">;
export type Fill = Tables<"fills">;
export type Holding = Tables<"holdings">;

/** Trader's balances, holdings, orders and fills; uses local paper-trading state without login, or cloud when signed in. */
export function useAccount(userId: string | undefined) {
  const qc = useQueryClient();
  const key = ["account", userId];
  const paper = useSyncExternalStore(subscribePaper, getPaperState, getPaperState);
  const q = useQuery({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const [acc, hold, ord, fil] = await Promise.all([
        supabase.from("accounts").select("*").maybeSingle(),
        supabase.from("holdings").select("*").gt("qty", 0),
        supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("fills").select("*").order("created_at", { ascending: false }).limit(200),
      ]);
      return { account: acc.data, holdings: hold.data ?? [], orders: ord.data ?? [], fills: fil.data ?? [] };
    },
  });
  useEffect(() => {
    if (!userId) return;
    const ch = supabase.channel(`acct-${userId}-${Math.random().toString(36).slice(2)}`);
    for (const table of ["orders", "accounts", "holdings", "fills"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` }, () => void qc.invalidateQueries({ queryKey: key }));
    }
    ch.subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const hasOpen = (q.data?.orders ?? []).some((o) => o.status === "open");
  useEffect(() => {
    if (!userId || !hasOpen) return;
    const t = setInterval(() => { void syncMyOrders().then((r) => { if (r.filled) void qc.invalidateQueries({ queryKey: key }); }).catch(() => undefined); }, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hasOpen]);
  if (userId) return q;
  return {
    ...q,
    isLoading: false,
    data: {
      account: { user_id: "paper", usdt: paper.account.usdt, usdt_locked: paper.account.usdt_locked, created_at: "", updated_at: "" },
      holdings: paper.holdings,
      orders: paper.orders,
      fills: paper.fills,
    },
  };
}
