import { evaluateOrder, type Book } from "./book";
import type { Fill, Holding, Order } from "@/hooks/useAccount";

const STORAGE_KEY = "tron:paper-account:v1";
export const PAPER_FEE_RATE = 0.001;
const FEE_RATE = PAPER_FEE_RATE;
export const BOOK_MAX_AGE_MS = 15000;
const INITIAL_USDT = 10000;

export type PaperAccount = {
  usdt: number;
  usdt_locked: number;
};

export type PaperState = {
  account: PaperAccount;
  holdings: Holding[];
  orders: Order[];
  fills: Fill[];
};

type Listener = () => void;
const listeners = new Set<Listener>();

function defaultState(): PaperState {
  return {
    account: { usdt: INITIAL_USDT, usdt_locked: 0 },
    holdings: [],
    orders: [],
    fills: [],
  };
}

function readState(): PaperState {
  if (typeof window === "undefined") return defaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<PaperState>;
    return {
      account: {
        usdt: Number(parsed.account?.usdt ?? INITIAL_USDT),
        usdt_locked: Number(parsed.account?.usdt_locked ?? 0),
      },
      holdings: Array.isArray(parsed.holdings) ? parsed.holdings : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      fills: Array.isArray(parsed.fills) ? parsed.fills : [],
    };
  } catch {
    return defaultState();
  }
}

let cache: PaperState | null = null;

export function getPaperState(): PaperState {
  if (!cache) cache = readState();
  return cache;
}

function saveState(next: PaperState) {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  for (const fn of listeners) fn();
}

export function subscribePaper(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function resetPaperAccount() {
  saveState(defaultState());
}

function uid() {
  return `paper-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export type PaperOrderInput = {
  assetId: string;
  symbol: string;
  venue: string;
  side: "buy" | "sell";
  type: "market" | "limit" | "stop_loss" | "take_profit";
  qty: number;
  price: number | null;
  triggerPrice: number | null;
};

export type PaperOrderResult = {
  orderId?: string;
  status: "filled" | "open" | "rejected";
  avg_fill_price?: number;
  reason?: string;
};

function applyFill(state: PaperState, order: Order, fillPrice: number, releaseLockUsdt: number, releaseLockQty: number): PaperState {
  const now = new Date().toISOString();
  const qty = Number(order.qty);
  const gross = qty * fillPrice;
  const fee = gross * FEE_RATE;

  let usdt = state.account.usdt;
  let usdtLocked = Math.max(0, state.account.usdt_locked - releaseLockUsdt);
  const holdings = state.holdings.map((h) => ({ ...h }));
  const hIdx = holdings.findIndex((h) => h.asset_id === order.asset_id);

  if (order.side === "buy") {
    usdt = Math.max(0, usdt - (gross + fee));
    if (hIdx === -1) {
      holdings.push({
        user_id: "paper",
        asset_id: order.asset_id,
        symbol: order.symbol.toLowerCase(),
        qty,
        locked: 0,
        avg_price: fillPrice,
        updated_at: now,
      });
    } else {
      const prev = holdings[hIdx];
      if (!prev) return state;
      const prevQty = Number(prev.qty);
      const nextQty = prevQty + qty;
      const nextAvg = nextQty > 0 ? (prevQty * Number(prev.avg_price) + gross) / nextQty : fillPrice;
      holdings[hIdx] = { ...prev, qty: nextQty, avg_price: nextAvg, updated_at: now };
    }
  } else {
    usdt += Math.max(0, gross - fee);
    if (hIdx !== -1) {
      const prev = holdings[hIdx];
      if (!prev) return state;
      const nextQty = Math.max(0, Number(prev.qty) - qty);
      const nextLocked = Math.max(0, Number(prev.locked) - releaseLockQty);
      if (nextQty <= 1e-10) {
        holdings.splice(hIdx, 1);
      } else {
        holdings[hIdx] = { ...prev, qty: nextQty, locked: nextLocked, updated_at: now };
      }
    }
  }

  const filledOrder: Order = {
    ...order,
    status: "filled",
    filled_at: now,
    locked_amount: 0,
    avg_fill_price: fillPrice,
  };

  const fill: Fill = {
    id: uid(),
    order_id: order.id,
    user_id: "paper",
    asset_id: order.asset_id,
    symbol: order.symbol.toLowerCase(),
    side: order.side,
    qty,
    price: fillPrice,
    fee,
    created_at: now,
  };

  const orders = state.orders.some((o) => o.id === order.id)
    ? state.orders.map((o) => (o.id === order.id ? filledOrder : o))
    : [filledOrder, ...state.orders].slice(0, 200);

  return {
    account: { usdt, usdt_locked: usdtLocked },
    holdings,
    orders,
    fills: [fill, ...state.fills].slice(0, 200),
  };
}

export function placePaperOrder(input: PaperOrderInput, book: Book): PaperOrderResult {
  const state = getPaperState();
  if (!Number.isFinite(book.at) || Date.now() - book.at > BOOK_MAX_AGE_MS || !book.bids.length || !book.asks.length) {
    return { status: "rejected", reason: "LIVE BOOK STALE / WAIT FOR REFRESH" };
  }
  if ((input.type === "stop_loss" || input.type === "take_profit") && input.side !== "sell") {
    return { status: "rejected", reason: "PROTECTIVE ORDERS REQUIRE A SELL POSITION" };
  }
  if (!Number.isFinite(input.qty) || input.qty <= 0) {
    return { status: "rejected", reason: "INVALID QUANTITY" };
  }
  if (input.type === "limit" && (!input.price || !Number.isFinite(input.price) || input.price <= 0)) {
    return { status: "rejected", reason: "INVALID LIMIT PRICE" };
  }
  if ((input.type === "stop_loss" || input.type === "take_profit") && (!input.triggerPrice || !Number.isFinite(input.triggerPrice) || input.triggerPrice <= 0)) {
    return { status: "rejected", reason: "INVALID TRIGGER PRICE" };
  }

  const decision = evaluateOrder(
    { side: input.side, type: input.type, qty: input.qty, price: input.price, trigger_price: input.triggerPrice },
    book,
  );

  if (input.type === "market" && decision === null) {
    return { status: "rejected", reason: "INSUFFICIENT LIVE BOOK DEPTH" };
  }

  const freeUsdt = state.account.usdt - state.account.usdt_locked;
  const holding = state.holdings.find((h) => h.asset_id === input.assetId);
  const freeAsset = holding ? Number(holding.qty) - Number(holding.locked) : 0;

  if (decision !== null) {
    const neededUsdt = input.qty * decision * (1 + FEE_RATE);
    if (input.side === "buy" && neededUsdt > freeUsdt + 1e-6) {
      return { status: "rejected", reason: "INSUFFICIENT PRACTICE USDT" };
    }
    if (input.side === "sell" && input.qty > freeAsset + 1e-10) {
      return { status: "rejected", reason: `INSUFFICIENT ${input.symbol.toUpperCase()}` };
    }
    const now = new Date().toISOString();
    const order: Order = {
      id: uid(),
      user_id: "paper",
      asset_id: input.assetId,
      symbol: input.symbol.toLowerCase(),
      venue: book.venue,
      side: input.side,
      type: input.type,
      qty: input.qty,
      price: input.price,
      trigger_price: input.triggerPrice,
      status: "open",
      filled_at: null,
      locked_amount: 0,
      reason: null,
      avg_fill_price: null,
      created_at: now,
    };
    const next = applyFill(state, order, decision, 0, 0);
    saveState(next);
    return { orderId: order.id, status: "filled", avg_fill_price: decision };
  }

  // Resting order: lock funds or asset
  const lockUsdt = input.side === "buy" ? input.qty * (input.price ?? 0) * (1 + FEE_RATE) : 0;
  const lockQty = input.side === "sell" ? input.qty : 0;
  if (input.side === "buy" && lockUsdt > freeUsdt + 1e-6) {
    return { status: "rejected", reason: "INSUFFICIENT PRACTICE USDT" };
  }
  if (input.side === "sell" && lockQty > freeAsset + 1e-10) {
    return { status: "rejected", reason: `INSUFFICIENT ${input.symbol.toUpperCase()}` };
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: uid(),
    user_id: "paper",
    asset_id: input.assetId,
    symbol: input.symbol.toLowerCase(),
    venue: book.venue,
    side: input.side,
    type: input.type,
    qty: input.qty,
    price: input.price,
    trigger_price: input.triggerPrice,
    status: "open",
    filled_at: null,
    locked_amount: input.side === "buy" ? lockUsdt : lockQty,
    reason: null,
    avg_fill_price: null,
    created_at: now,
  };

  const nextHoldings = state.holdings.map((h) =>
    h.asset_id === input.assetId && lockQty > 0 ? { ...h, locked: Number(h.locked) + lockQty, updated_at: now } : h,
  );

  saveState({
    ...state,
    account: { ...state.account, usdt_locked: state.account.usdt_locked + lockUsdt },
    holdings: nextHoldings,
    orders: [order, ...state.orders.filter(o => o.status === "open"), ...state.orders.filter(o => o.status !== "open").slice(0, 200)],
  });
  return { orderId: order.id, status: "open" };
}

export function cancelPaperOrder(orderId: string): boolean {
  const state = getPaperState();
  const order = state.orders.find((o) => o.id === orderId && o.status === "open");
  if (!order) return false;
  const now = new Date().toISOString();
  const releaseUsdt = order.side === "buy" ? Number(order.qty) * Number(order.price ?? 0) * (1 + FEE_RATE) : 0;
  const releaseQty = order.side === "sell" ? Number(order.qty) : 0;

  saveState({
    ...state,
    account: {
      ...state.account,
      usdt_locked: Math.max(0, state.account.usdt_locked - releaseUsdt),
    },
    holdings: state.holdings.map((h) =>
      h.asset_id === order.asset_id && releaseQty > 0
        ? { ...h, locked: Math.max(0, Number(h.locked) - releaseQty), updated_at: now }
        : h,
    ),
    orders: state.orders.map((o) => (o.id === orderId ? { ...o, status: "cancelled", locked_amount: 0 } : o)),
  });
  return true;
}

/** Match resting paper orders for an asset whenever its live book updates. */
export function matchPaperOrdersForBook(assetId: string, book: Book): number {
  if (Date.now() - book.at > BOOK_MAX_AGE_MS || !book.bids.length || !book.asks.length) return 0;
  let state = getPaperState();
  const openForAsset = state.orders.filter((o) => o.status === "open" && o.asset_id === assetId);
  if (!openForAsset.length) return 0;
  let filled = 0;
  for (const o of openForAsset) {
    const decision = evaluateOrder(
      {
        side: o.side as "buy" | "sell",
        type: o.type as "market" | "limit" | "stop_loss" | "take_profit",
        qty: Number(o.qty),
        price: o.price !== null ? Number(o.price) : null,
        trigger_price: o.trigger_price !== null ? Number(o.trigger_price) : null,
      },
      book,
    );
    if (decision !== null) {
      const lockUsdt = o.side === "buy" ? Number(o.qty) * Number(o.price ?? 0) * (1 + FEE_RATE) : 0;
      const lockQty = o.side === "sell" ? Number(o.qty) : 0;
      const freeUsdt = state.account.usdt - state.account.usdt_locked + lockUsdt;
      const holding = state.holdings.find(h => h.asset_id === assetId);
      const freeQty = holding ? Number(holding.qty) - Number(holding.locked) + lockQty : 0;
      if (o.side === "buy" ? Number(o.qty) * decision * (1 + FEE_RATE) > freeUsdt + 1e-6 : Number(o.qty) > freeQty + 1e-10) continue;
      state = applyFill(state, o, decision, lockUsdt, lockQty);
      filled++;
    }
  }
  if (filled > 0) saveState(state);
  return filled;
}