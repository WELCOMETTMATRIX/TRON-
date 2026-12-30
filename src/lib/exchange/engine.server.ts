import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { evaluateOrder, fetchVenueBook, type Venue } from "./book";

/** Matches every open order (optionally one user's) against the live venue book it was placed on. */
export async function matchOpenOrders(userId?: string) {
  let q = supabaseAdmin.from("orders").select("*").eq("status", "open").limit(500);
  if (userId) q = q.eq("user_id", userId);
  const { data: orders, error } = await q;
  if (error) throw new Error(error.message);
  const books = new Map<string, Awaited<ReturnType<typeof fetchVenueBook>>>();
  let filled = 0;
  for (const o of orders ?? []) {
    const key = `${o.venue}:${o.symbol}`;
    if (!books.has(key)) books.set(key, await fetchVenueBook(o.venue as Venue, o.symbol));
    const book = books.get(key);
    if (!book) continue;
    const price = evaluateOrder({ side: o.side as "buy" | "sell", type: o.type as "limit", qty: Number(o.qty), price: o.price == null ? null : Number(o.price), trigger_price: o.trigger_price == null ? null : Number(o.trigger_price) }, book);
    if (price == null) continue;
    const { data, error: e } = await supabaseAdmin.rpc("fill_order", { p_order: o.id, p_price: price });
    if (!e && (data as { status?: string } | null)?.status === "filled") filled++;
  }
  return { checked: orders?.length ?? 0, filled };
}
