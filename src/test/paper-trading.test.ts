import { beforeEach, describe, expect, it } from 'vitest';
import { cancelPaperOrder, getPaperState, matchPaperOrdersForBook, placePaperOrder, resetPaperAccount, type PaperOrderInput } from '@/lib/exchange/paper';
import type { Book } from '@/lib/exchange/book';

const live = (): Book => ({ venue: 'binance', pair: 'BTCUSDT', bids: [[99, 10]], asks: [[101, 1], [102, 10]], trades: [], at: Date.now() });
const input: PaperOrderInput = { assetId: 'bitcoin', symbol: 'btc', venue: 'binance', side: 'buy', type: 'market', qty: 2, price: null, triggerPrice: null };
beforeEach(() => resetPaperAccount());
describe('guest paper execution', () => {
  it('starts with 10000 practice USDT without an account', () => expect(getPaperState().account.usdt).toBe(10000));
  it('walks exchange asks and charges a 0.1 percent fee', () => {
    expect(placePaperOrder(input, live()).avg_fill_price).toBe(101.5);
    expect(getPaperState().account.usdt).toBeCloseTo(9796.797);
    expect(getPaperState().fills[0]?.fee).toBeCloseTo(0.203);
    expect(getPaperState().holdings[0]?.qty).toBe(2);
  });
  it('rejects stale exchange prices without changing balances', () => {
    expect(placePaperOrder(input, { ...live(), at: Date.now() - 16000 }).status).toBe('rejected');
    expect(getPaperState().account.usdt).toBe(10000);
  });
  it('rejects market sizes beyond visible exchange depth instead of resting them', () => {
    expect(placePaperOrder({ ...input, qty: 20 }, live()).status).toBe('rejected');
    expect(getPaperState().orders).toHaveLength(0);
  });
  it('reserves limit cost including fees and releases it on cancellation', () => {
    const result = placePaperOrder({ ...input, type: 'limit', price: 95 }, live());
    expect(result.status).toBe('open');
    expect(getPaperState().account.usdt_locked).toBeCloseTo(190.19);
    if (!result.orderId) throw new Error('Missing order');
    expect(cancelPaperOrder(result.orderId)).toBe(true);
    expect(getPaperState().account.usdt_locked).toBe(0);
  });
  it('fills a resting limit at the new exchange price and releases its reserve', () => {
    placePaperOrder({ ...input, type: 'limit', price: 95 }, live());
    expect(matchPaperOrdersForBook('bitcoin', { ...live(), bids: [[93, 10]], asks: [[94, 10]] })).toBe(1);
    expect(getPaperState().fills[0]?.price).toBe(94);
    expect(getPaperState().account.usdt_locked).toBe(0);
    expect(getPaperState().account.usdt).toBeCloseTo(9811.812);
  });
  it('reserves a protective sell and executes when its stop is reached', () => {
    placePaperOrder(input, live());
    expect(placePaperOrder({ ...input, side: 'sell', type: 'stop_loss', triggerPrice: 95 }, live()).status).toBe('open');
    expect(getPaperState().holdings[0]?.locked).toBe(2);
    expect(matchPaperOrdersForBook('bitcoin', { ...live(), bids: [[94, 10]], asks: [[96, 10]] })).toBe(1);
    expect(getPaperState().holdings).toHaveLength(0);
    expect(getPaperState().fills[0]?.price).toBe(94);
  });
  it('cannot sell assets that are not owned', () => {
    expect(placePaperOrder({ ...input, side: 'sell' }, live()).status).toBe('rejected');
    expect(getPaperState().account.usdt).toBe(10000);
  });
});