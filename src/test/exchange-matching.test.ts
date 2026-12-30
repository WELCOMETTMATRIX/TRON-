import { describe, expect, it } from "vitest";
import { bookStats, evaluateOrder, matchesReference, walkBook, type Book } from "@/lib/exchange/book";

const book: Pick<Book, "bids" | "asks"> = { bids: [[99, 1], [98, 2]], asks: [[101, 1], [102, 2]] };

describe("exchange matching", () => {
  it("market buy walks asks to a volume-weighted price", () => {
    expect(walkBook("buy", 2, book)).toEqual({ avgPrice: 101.5, worstPrice: 102 });
  });
  it("market order larger than visible depth is not fillable", () => {
    expect(walkBook("sell", 4, book)).toBeNull();
  });
  it("limit buy below best ask rests; at/above it fills no worse than the limit", () => {
    expect(evaluateOrder({ side: "buy", type: "limit", qty: 1, price: 100, trigger_price: null }, book)).toBeNull();
    expect(evaluateOrder({ side: "buy", type: "limit", qty: 1, price: 101.5, trigger_price: null }, book)).toBe(101);
  });
  it("stop-loss triggers when best bid falls to the trigger", () => {
    expect(evaluateOrder({ side: "sell", type: "stop_loss", qty: 1, price: null, trigger_price: 95 }, book)).toBeNull();
    expect(evaluateOrder({ side: "sell", type: "stop_loss", qty: 1, price: null, trigger_price: 99 }, book)).toBe(99);
  });
  it("take-profit triggers when best bid rises to the trigger", () => {
    expect(evaluateOrder({ side: "sell", type: "take_profit", qty: 1, price: null, trigger_price: 100 }, book)).toBeNull();
    expect(evaluateOrder({ side: "sell", type: "take_profit", qty: 1, price: null, trigger_price: 99 }, book)).toBe(99);
  });
  it("spread and buy pressure come from the visible book", () => {
    const s = bookStats(book);
    expect(s.spread).toBe(2);
    expect(s.pressure).toBeCloseTo((99 + 196) / (99 + 196 + 101 + 204));
  });
  it("rejects a same-ticker book priced far from the asset", () => {
    expect(matchesReference({ ...book, venue: "mexc", pair: "X", trades: [], at: 0 }, 300)).toBe(false);
  });
});
