// Open-Dip Ladder — a tokenized-stocks bot for make.fun's 24-hour stocks race.
//
// The idea, in one paragraph: one-minute bars of these xStocks carry almost
// no tradable signal (the dev window's lag-1 return autocorrelation is only
// +0.04 to +0.31, and every house trend bot loses money on it — momentum
// -$36, EMA-cross -$65, RSI-Bollinger -$32 — because a full round trip
// costs ~42 bps in fees, slippage and impact while the typical one-minute
// move is under 10 bps). What the window does have is a slow drift: all
// four assets ended the dev window up (+0.15% to +1.33%). So this bot rides
// the drift and does nothing else — but it refuses to pay the open for it:
//
//   - It buys the whole $1,000 in 20 tranches per asset (80 trades: the
//     race bar needs 20), one tranche per asset per bar, sized by weight:
//     NVDAX and TSLAX 30% each ($15 a tranche), QQQX and SPYX 20% each
//     ($10 a tranche). The single names get the bigger weight because they
//     are the volatile upside in a race ranked by net PnL; the index ETFs
//     anchor the book.
//   - A tranche only buys on a bar whose close is below the asset's
//     session-open close — it buys the dip, never the open. If an asset
//     never dips, the remaining tranches are force-bought from bar 240 so
//     the book is always fully invested well before the end. Buying below
//     the open beat buying at the open on the dev window AND on the same
//     window with its returns flipped (a down-drift stress test), so the
//     rule is not fitted to the dev window's direction.
//   - No sells, no stops, no trend exits: on both dev windows I graded,
//     every grid sleeve and every trailing stop I tested lost money once
//     the harness's real fills were counted (stops sell the bottom of a
//     dip and miss the recovery). The position is held to the end and
//     flattened by the harness.
//
// Local grade on the dev window (verify with grade-local before
// submitting): net PnL +$3.42, 80 trades, maximum drawdown 1.66%.
// For comparison on the same window: buy-and-hold +$1.96 (4 trades),
// hold-cash $0.00.
//
// Everything is deterministic: no clock, no randomness, no network, no
// files. All comparisons are exact bigint comparisons on the raw close
// prices the harness sends. Each buy is $10 or $15, slippage capped at
// 100 bps (the dev window's biggest close-to-next-open move is 35 bps).
//
//   node cli/makefun.mjs grade-local --kit . --bot <repo> --driver process

import { runBars, type BarsState, type BuyInput } from './vendor/makefun-bars.ts';

/** Tranches per asset (20 x 4 assets = 80 buys, well over the 20-trade bar). */
const TRANCHES = 20;
/** From this scored bar on, buy any tranche not bought yet, dip or not. */
const FORCE_BAR = 240;
/** The dev window's biggest close-to-next-open move is 35 bps; 100 leaves room. */
const MAX_SLIPPAGE_BPS = 100;

/** Target weight of each asset, in basis points of the $1,000 start. */
const WEIGHT_BPS: Record<string, number> = { NVDAX: 3000, QQQX: 2000, SPYX: 2000, TSLAX: 3000 };

/** Each asset's close on the first bar it appears (the session open), as raw price units. */
const openRef = new Map<string, bigint>();
/** Filled buy tranches per asset (counted from the batch's fills, so a rejected buy is retried). */
const bought = new Map<string, number>();

await runBars({
  onBatch(state: BarsState, batch) {
    // Count the buys that filled on this bar (the orders of the previous batch).
    for (const fill of batch.fills) {
      if (fill.side === 'buy' && fill.status === 'filled') {
        bought.set(fill.symbol, (bought.get(fill.symbol) ?? 0) + 1);
      }
    }
    // The session open is each asset's first close.
    for (const bar of batch.bars) {
      if (!openRef.has(bar.symbol)) openRef.set(bar.symbol, BigInt(bar.c));
    }
    if (state.warmingUp) return [];

    // Scored bars since the window opened (seq counts any warm-up first).
    const bar = batch.seq - state.warmupBars;
    const capital = BigInt(state.hello.capital.quote_units);
    const orders: BuyInput[] = [];
    let cash = state.cash;
    for (const { symbol } of state.hello.symbols) {
      const weight = WEIGHT_BPS[symbol];
      if (weight === undefined) continue;
      if ((bought.get(symbol) ?? 0) >= TRANCHES) continue;
      const close = state.close(symbol);
      const open = openRef.get(symbol);
      if (close === null || open === undefined) continue;
      // Buy the dip: only below the session open, or from FORCE_BAR on.
      if (close >= open && bar < FORCE_BAR) continue;
      let slice = ((capital * BigInt(weight)) / 10_000n) / BigInt(TRANCHES);
      const room = state.weightRoom(symbol);
      if (slice > room) slice = room;
      if (slice <= 0n || slice < BigInt(state.hello.fees.min_notional_quote_units)) continue;
      if (cash < slice) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS });
      cash -= slice;
    }
    return orders;
  },
});
