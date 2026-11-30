# cbbtc-washout-race

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/snavvansa/cbbtc-washout-race/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/snavvansa/cbbtc-washout-race/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A paper-trading bot for cbBTC on its Orca Whirlpool (1-minute on-chain bars, agent-fun/bars-replay/v1). It stays in cash and takes at most a couple of full-size trades a day: a washout rebound (a deep fall below the recent high, then the first bounce off the low) or a breakout above the previous two hours' high. Positions exit on a take-profit, a trailing stop, a hard stop or a time limit. Node 22, standard library plus the kit's SDK shim in `vendor/`. Simulation only: no real money is traded.

## Run it

```sh
node main.ts   # speaks the protocol on stdin/stdout; grade it with the kit: node cli/makefun.mjs grade-local --kit . --bot <this repo>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=7pb8t6nt&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
