import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { evaluateOrder, fetchVenueBook, resolveBook, VENUES, walkBook } from "./book";

const PlaceInput = z.object({
  assetId: z.string().min(1).max(120),
  symbol: z.string().regex(/^[a-z0-9]{1,20}$/i),
  refPrice: z.number().positive().nullable(),
  venue: z.enum(VENUES).nullable(),
  side: z.enum(["buy", "sell"]),
  type: z.enum(["market", "limit", "stop_loss", "take_profit"]),
  qty: z.number().positive().finite(),
  price: z.number().positive().finite().nullable(),
  triggerPrice: z.number().positive().finite().nullable(),
});

export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => PlaceInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const symbol = data.symbol.toLowerCase();
    // Server re-reads the live book; client-supplied prices are never trusted for execution.
    const book = (data.venue && (await fetchVenueBook(data.venue, symbol))) || (await resolveBook(symbol, data.refPrice));
    if (!book) throw new Error("No live order book is available for this asset right now.");
    if (data.type === "limit" && !data.price) throw new Error("Limit price required");
    if ((data.type === "stop_loss" || data.type === "take_profit") && !data.triggerPrice) throw new Error("Trigger price required");
    let lockPrice = data.price ?? book.asks[0]?.[0] ?? 0;
    if (data.type === "market") {
      const walk = walkBook(data.side, data.qty, book);
      if (!walk) throw new Error("Order is larger than the visible order book depth.");
      lockPrice = walk.worstPrice;
    }
    const { data: order, error } = await supabaseAdmin.rpc("place_order", {
      p_user: context.userId, p_asset: data.assetId, p_symbol: symbol, p_venue: book.venue, p_side: data.side, p_type: data.type,
      p_qty: data.qty, p_price: data.price as number, p_trigger: data.triggerPrice as number, p_lock_price: lockPrice,
    });
    if (error) throw new Error(error.message);
    const o = order as { id: string; status: string };
    const fill = evaluateOrder({ side: data.side, type: data.type, qty: data.qty, price: data.price, trigger_price: data.triggerPrice }, book);
    if (fill != null) {
      const { data: filled, error: e } = await supabaseAdmin.rpc("fill_order", { p_order: o.id, p_price: fill });
      if (e) throw new Error(e.message);
      return filled as { id: string; status: string; avg_fill_price: number | null; reason: string | null };
    }
    if (data.type === "market") {
      await supabaseAdmin.rpc("cancel_order", { p_order: o.id, p_user: context.userId, p_reason: "Book moved before execution" });
      throw new Error("The book moved before execution. Try again.");
    }
    return order as { id: string; status: string; avg_fill_price: number | null; reason: string | null };
  });

export const cancelOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("cancel_order", { p_order: data.orderId, p_user: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const syncMyOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { matchOpenOrders } = await import("./engine.server");
    return matchOpenOrders(context.userId);
  });
