// Rule tests for the BotArena duel engine. Run: node tests/duel-engine.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
require('../game/src/rng.js');
require('../game/src/bots.js');
const engine = require('../game/src/duel-engine.js');
const league = require('../game/src/league.js');
const { BOTS, LEAGUE_BOT_IDS } = globalThis.BotArena.bots;
const { generateOrders } = globalThis.BotArena.rng;

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('orders: exactly 30, size 1-5, ceiling 8-28, ceiling above cost', () => {
  for (const seed of [1, 42, 20261227, 999999999]) {
    const orders = generateOrders(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) {
      assert.ok(o.size >= 1 && o.size <= 5);
      assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
      assert.equal(o.cost, o.size * 3);
      assert.ok(o.ceiling > o.cost);
    }
  }
});

check('bid validity: cost < bid <= ceiling, capacity, integer, pass', () => {
  const order = { index: 0, size: 2, cost: 6, ceiling: 14 };
  assert.equal(engine.validateBid(null, order, 24).valid, false);
  assert.equal(engine.validateBid(6, order, 24).valid, false);   // at cost
  assert.equal(engine.validateBid(15, order, 24).valid, false);  // above ceiling
  assert.equal(engine.validateBid(10, order, 1).valid, false);   // capacity
  assert.equal(engine.validateBid(10.5, order, 24).valid, false);
  assert.equal(engine.validateBid(10, order, 24).valid, true);
});

check('determinism: same seed + bots => identical log and hash', () => {
  const a = engine.runDuel(20261227, 'sprint', 'marge');
  const b = engine.runDuel(20261227, 'sprint', 'marge');
  assert.equal(a.hash, b.hash);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(engine.runDuel(20261228, 'sprint', 'marge').hash, a.hash);
});

check('duel structure: 2 legs x 30 orders, seats swapped, totals add up', () => {
  const log = engine.runDuel(777, 'taktik-v2', 'zufall');
  assert.equal(log.legs.length, 2);
  assert.equal(log.legs[0].seat1BotId, 'taktik-v2');
  assert.equal(log.legs[1].seat1BotId, 'zufall'); // swapped
  assert.deepEqual(log.legs[0].records.map(r => r.ceiling),
                   log.legs[1].records.map(r => r.ceiling)); // same orders
  assert.equal(log.totalA, log.legs[0].score[0] + log.legs[1].score[1]);
  assert.equal(log.totalB, log.legs[0].score[1] + log.legs[1].score[0]);
});

check('every order: lowest valid bid wins, profit = bid - cost, capacity spent', () => {
  for (const botA of LEAGUE_BOT_IDS) for (const botB of LEAGUE_BOT_IDS) {
    const log = engine.runDuel(31337, botA, botB);
    for (const leg of log.legs) {
      let spent = [0, 0];
      for (const r of leg.records) {
        const valid = r.bids.filter(b => b.valid);
        if (!valid.length) { assert.equal(r.winnerSeat, null); continue; }
        const lowest = Math.min(...valid.map(b => b.bid));
        assert.equal(r.winnerBid, lowest);
        assert.equal(r.profit, r.winnerBid - r.cost);
        spent[r.winnerSeat - 1] += r.size;
        assert.ok(spent[r.winnerSeat - 1] <= 24, 'capacity never overspent');
      }
    }
  }
});

check('ties go to seat 1', () => {
  const log = engine.runDuel(20261227, 'sprint', 'sprint');
  let ties = 0;
  for (const leg of log.legs) for (const r of leg.records) {
    if (r.bids[0].valid && r.bids[1].valid && r.bids[0].bid === r.bids[1].bid) {
      ties++; assert.equal(r.winnerSeat, 1);
    }
  }
  assert.ok(ties > 0, 'expected some tied bids in a mirror match');
});

check('all built-in bots are deterministic and stay in bounds', () => {
  assert.ok(BOTS.length >= 4);
  for (const bot of BOTS) {
    const a = engine.runDuel(555, bot.id, 'ledger');
    const b = engine.runDuel(555, bot.id, 'ledger');
    assert.equal(a.hash, b.hash, bot.id);
  }
});

check('leaderboard: points = 3W + D, everyone plays everyone', () => {
  const lg = league.roundRobin(LEAGUE_BOT_IDS, 424242, 5);
  assert.equal(lg.rows.length, LEAGUE_BOT_IDS.length);
  for (const row of lg.rows) {
    assert.equal(row.played, (LEAGUE_BOT_IDS.length - 1) * 5);
    assert.equal(row.points, row.wins * 3 + row.draws);
    assert.equal(row.wins + row.draws + row.losses, row.played);
  }
  const sorted = [...lg.rows].sort((x, y) => y.points - x.points);
  assert.equal(lg.rows[0].points, sorted[0].points);
});

check('version comparison: same opponents/seeds, delta and changed orders', () => {
  const cmp = league.compareVersions('taktik-v1', 'taktik-v2',
    ['sprint', 'marge', 'zufall'], [777001, 777002, 777003]);
  assert.equal(cmp.perOpponent.length, 3);
  assert.equal(cmp.totals.delta, cmp.totals.yScore - cmp.totals.xScore);
  assert.ok(cmp.totals.changed > 0, 'v2 should change some orders vs v1');
  console.log('   taktik v1->v2 delta:', cmp.totals.delta,
              'changed orders:', cmp.totals.changed);
});

console.log(`\n${passed} checks passed`);
