# Open-Dip Ladder — a tokenized-stocks bot for make.fun

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/chipgaodn/stocks-race-24h/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/chipgaodn/stocks-race-24h/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

Entry for make.fun's ["Race a tokenized stock trading bot live for 24 hours"](https://make.fun/bounty/stocks-race-24h-20261202-0400)
(`stocks-race-24h-20261202-0400`): a bot that trades four tokenized US
stocks and ETFs (NVDAX, QQQX, SPYX, TSLAX) against USDC, one closed
1-minute bar at a time, on a replay of on-chain Raydium prices. $1,000 of
paper money, long only, no leverage.

## The idea

One-minute bars of these xStocks carry almost no tradable signal: the dev
window's lag-1 return autocorrelation is only +0.04 to +0.31, and every
house trend bot loses money on it (momentum −$36, EMA-cross −$65,
RSI-Bollinger −$32), because a full round trip costs ~42 bps in fees,
slippage and impact while the typical one-minute move is under 10 bps.
What the window does have is a slow drift — all four assets ended the dev
window up (+0.15% to +1.33%). So this bot rides the drift and does nothing
else, but it refuses to pay the open for it: it buys the whole $1,000 in 20
tranches per asset (80 trades), one tranche per asset per bar, and a tranche
only buys on a bar whose close is below the asset's session-open close. If
an asset never dips, the remaining tranches are force-bought from bar 240.
Buying below the open beat buying at the open on the dev window and on the
same window with its returns flipped (a down-drift stress test), so the rule
is not fitted to the dev window's direction. No sells, no stops, no trend
exits: every grid sleeve and trailing stop tested lost money once the
harness's real fills were counted.

Weights: NVDAX and TSLAX 30% each, QQQX and SPYX 20% each — the single
names carry the volatile upside in a race ranked by net PnL, the index ETFs
anchor the book.

## Local grade (dev window, `grade-local --driver process`)

- Net PnL **+$3.42** (return +0.34%), **80 trades**, max drawdown 1.66%.
- Per-asset net PnL: TSLAX +$3.16, QQQX +$0.47, NVDAX −$0.03, SPYX −$0.18.
  Fees $2.00 total. Net PnL at 2x fees still +$1.42.
- For comparison on the same window: buy-and-hold +$1.96 (4 trades),
  momentum −$36.40, EMA-cross −$64.77, hold-cash $0.00.

## Layout

- `main.ts` — the bot (Node 22, standard library only).
- `vendor/makefun-bars.ts` — the kit's bars-replay SDK shim, byte-identical.

## Grade it

```
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```
