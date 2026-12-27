# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/li8888079-glitch/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/li8888079-glitch/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel
live, replay a loss order by order, run a round-robin leaderboard, and
compare two versions of your own bot on identical tasks. Everything is
deterministic: the same seed and the same two bots always produce exactly
the same duel log — and the same short log hash, shown on the arena and
replay screens.

![Live duel](screenshots/1-live-duel.jpg)

## Open the app

No build step, no network. Either open `game/index.html` directly in
desktop Chrome, or serve the folder:

```sh
node tools/serve.mjs        # then open http://localhost:8080
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs 1–5 capacity units
  and has a price ceiling of 8–28 points.
- Each bot starts a leg with **24 capacity units**. Cost is 3 points/unit.
- On every order both bots submit one hidden integer bid, or pass. A bid is
  valid only if it is **above cost**, **at or below the ceiling**, and the
  bot has enough capacity left.
- The **lowest valid bid wins**; equal bids go to the fixed seat priority
  (seat 1). The winner spends the capacity and earns `bid − cost`.
- The whole 30-order sequence is played **twice with seats swapped**.
  Higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward/back through all 60 orders (2 legs × 30) with both bids, the
   winner, capacity left and running score visible.
2. **Replay** — reopen any finished duel from its seed and step through
   every order; the panel under the stage shows why each order was won or
   lost (validity, underbid, tie-break, unopposed). Seed and log hash are
   always on screen.
3. **Leaderboard** — round-robin of all 8 built-in bots (each pair, both
   seat orders, several seeds) with wins/draws/losses, league points
   (3 per win, 1 per draw), average score and a head-to-head matrix.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the total delta, per-opponent
   bars, and the orders where the result changed, biggest swing first.
5. **Developer** — the bot interface, how to add a bot, and JSON
   export/import of a full duel log (import re-verifies the log hash).

## Built-in bots

Deterministic reference strategies in `game/src/bots.js`:

| Bot | Idea |
|---|---|
| **Sprint** (+ v2) | Bids low to win volume; v2 skips fat, thin orders |
| **Marge** | Bids for margin, not wins |
| **Taktik v1 / v2** | Adapts to remaining capacity and orders left; v2 also prices profit density |
| **Zufall-fix** | Seeded pseudo-random — same seed, same "random" bids |
| **Sniper** | Passes almost everything, pounces on dense orders |
| **Ledger** | Expected-value accountant, learns from revealed history |

## The bot interface

A bot is a JavaScript function that receives the visible state and returns
a bid or pass (`null`). It never sees the opponent's hidden bid:

```js
{
  id: 'my-bot', name: 'MyBot', tagline: 'What it does',
  bid(state) {
    const { order, capacityLeft, ordersLeft } = state;
    // state also carries: score, seat, leg, seed, history (revealed orders)
    if (capacityLeft < order.size) return null;      // pass
    return order.cost + 2;                            // valid: cost < bid <= ceiling
  }
}
```

**Add a bot:** add an entry like the one above to `BOTS` in
`game/src/bots.js` and reload — it appears in every picker, the league and
version comparison. Keep it deterministic (no `Math.random()`, no clock);
use `BotArena.rng.seededFloat(seed, salt, index)` like Zufall-fix does.

## Source layout

```
game/index.html            the app shell (5 screens)
game/styles.css            neon arena theme, system fonts only
game/src/rng.js            seeded PRNG, order generation, log hashing
game/src/bots.js           the 8 built-in bot strategies
game/src/duel-engine.js    sealed-bid rules, legs, seat swap, duel log
game/src/league.js         round-robin leaderboard + version comparison
game/src/render-arena.js   bot cards + order stage + 60-order timeline
game/src/render-screens.js replay why-panel, league, comparison views
game/src/main.js           tabs, playback, export/import, ?shot=1..4 presets
main.ts                    copies game/ + screenshots/ to /output, writes dossier.json
tests/duel-engine.test.mjs rule tests: node tests/duel-engine.test.mjs
```

## Determinism, verified

```sh
node tests/duel-engine.test.mjs   # 9 rule checks, incl. identical log + hash per seed
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real captures of the app (`?shot=1..4` presets):
1. live duel in progress, 2. replay stepped to a tied order,
3. leaderboard, 4. version comparison. Seed and log hash are readable
in screenshots 1 and 2.

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
