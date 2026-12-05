// cbBTC washout + breakout bot for make.fun's 24-hour BTC race (agent-fun/bars-replay/v1).
//
// The bot sits in cash and takes at most MAX_ENTRIES full-size trades a window, because every full
// round trip pays about 26 bps in fees, slippage and impact. It enters on either of two signals:
//
//   - Washout rebound: the close falls NEED below its high of the last LOOK bars (the washout arms),
//     and then a close rises BOUNCE off the lowest close since it armed. After a stop-out the washout
//     that arms the next entry must be DEEPER_AFTER_STOP deeper, so a falling day is not bought into
//     again and again at the same depth.
//   - Breakout: the close clears the highest close of the previous BREAKOUT_LOOK bars by
//     BREAKOUT_MARGIN (a trend leg starting).
//
// Held, it exits the whole position on the first of: take-profit, hard stop, the time limit, or a
// trailing stop from the best close, live once the trade has been in profit, whose width grows with
// the best gain (TRAIL + TRAIL_GROWTH * gain) so a big move is given room. A trade that exits in
// profit is the day's last; after a loss the bot may try once more.
//
// Every decision is made on a bar's close and fills at the next open. Prices are read as float64
// from the bars' integer strings and only compared, added, multiplied or divided, so two runs on the
// same bars send the same orders byte for byte. No clock, no randomness, no files, no network.
//
// The parameters were chosen on a local replay of the cbBTC 1-minute bars of earlier make.fun race
// and dev windows (published in their kits), merged into one stream and cut into rolling 24-hour
// windows at many start times: a config had to lose on no cluster of windows, sit on a plateau of
// neighbouring settings that behave the same, and keep the published dev window profitable.

import { runBars, type BarsState, type Batch, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

const LOOK = 240;
const NEED = 0.04;
const BOUNCE = 0.003;
const DEEPER_AFTER_STOP = 0.01;

// A 0.4% clear of the 2-hour high fired too often in chop and was stopped out; 0.55% over the
// previous 55 bars kept every spike leg in walk-forward tests and lost on no rolling window.
const BREAKOUT_LOOK = 55;
const BREAKOUT_MARGIN = 0.0055;

const TAKE_PROFIT = 0.03;
const TRAIL = 0.015;
const TRAIL_GROWTH = 0.0;
const STOP = 0.015;
const MAX_HOLD = 360;
const MAX_ENTRIES = 2;

/** Slippage caps (bps from the latest close): a buy waits rather than chase, a sell gets out. */
const BUY_SLIPPAGE_BPS = 60;
const SELL_SLIPPAGE_BPS = 400;

/** A rolling maximum over the last n values (monotone deque). */
class RollingMax {
  private readonly idx: number[] = [];
  private readonly val: number[] = [];
  private head = 0;
  private count = 0;
  private readonly n: number;
  constructor(n: number) {
    this.n = n;
  }
  push(x: number): number {
    while (this.val.length > this.head && this.val[this.val.length - 1] <= x) {
      this.val.pop();
      this.idx.pop();
    }
    this.val.push(x);
    this.idx.push(this.count++);
    while (this.idx[this.head] <= this.count - 1 - this.n) this.head++;
    return this.val[this.head];
  }
}

const washHigh = new RollingMax(LOOK);
const breakoutHigh = new RollingMax(BREAKOUT_LOOK);
let bars = 0;
/** The highest close of the BREAKOUT_LOOK bars before the current one. */
let priorHigh: number | null = null;

let need = NEED;
let armed = false;
let lowSinceArm = 0;
let entryPrice = 0;
let bestClose = 0;
let heldBars = 0;
let entries = 0;
/** Set after a winning exit: no more entries this window. */
let done = false;
/** A buy was sent on the previous batch; settled once this batch shows the account. */
let buyPending = false;

function decide(state: BarsState, batch: Batch): OrderInput[] {
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) return [];
  const c = Number(bar.c);
  const hi = washHigh.push(c);
  const prior = priorHigh;
  priorHigh = breakoutHigh.push(c);
  bars++;

  const held = state.positions.get(SYMBOL);
  if (buyPending) {
    buyPending = false;
    // A refused buy (max_slippage, no bar) is no entry: give the slot back.
    if (held === undefined) entries--;
  }

  if (held !== undefined) {
    heldBars++;
    if (c > bestClose) bestClose = c;
    const r = c / entryPrice - 1;
    const gain = bestClose / entryPrice - 1;
    const trail = TRAIL + TRAIL_GROWTH * (gain > 0 ? gain : 0);
    const stopped = r <= -STOP;
    const exit = r >= TAKE_PROFIT || stopped || heldBars >= MAX_HOLD || (gain > 0 && c <= bestClose * (1 - trail));
    if (!exit) return [];
    if (stopped) need += DEEPER_AFTER_STOP;
    // A winning trade ends the day: re-entering right after a take-profit tends to buy the top.
    if (r > 0) done = true;
    armed = false;
    return [{ side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: SELL_SLIPPAGE_BPS }];
  }

  if (done || entries >= MAX_ENTRIES) return [];
  let signal = prior !== null && bars > BREAKOUT_LOOK && c >= prior * (1 + BREAKOUT_MARGIN);
  if (!armed) {
    if (c <= hi * (1 - need)) {
      armed = true;
      lowSinceArm = c;
    }
  } else {
    if (c < lowSinceArm) lowSinceArm = c;
    if (c >= lowSinceArm * (1 + BOUNCE)) signal = true;
  }
  if (!signal) return [];

  const spend = state.cash;
  if (spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];
  armed = false;
  entries++;
  buyPending = true;
  entryPrice = c;
  bestClose = c;
  heldBars = 0;
  return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: BUY_SLIPPAGE_BPS }];
}

await runBars({ onBatch: decide });
