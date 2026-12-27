// bots.js — the built-in reference bots.
// A bot is a pure function: bid(state) -> integer bid, or null to pass.
// state = { order:{index,size,cost,ceiling}, capacityLeft, score,
//           ordersLeft, seat, leg, seed, history:[revealed orders] }
// Bots never see the opponent's hidden bid. All behaviour is deterministic.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};
  var rng = BA.rng || (typeof require !== 'undefined' ? require('./rng.js') : null);

  function clampBid(state, bid) {
    var o = state.order;
    if (state.capacityLeft < o.size) return null;
    bid = Math.round(bid);
    if (bid <= o.cost) bid = o.cost + 1;
    if (bid > o.ceiling) return null; // cannot bid profitably under ceiling
    return bid;
  }
  function marginRoom(state) { return state.order.ceiling - state.order.cost; }
  // Profit pool per capacity unit: small orders are usually far denser,
  // and capacity (24) is the scarce resource across 30 orders.
  function density(state) { return marginRoom(state) / state.order.size; }
  function tooThin(state, minDensity) {
    return density(state) < minDensity && state.ordersLeft > 7;
  }

  // Sprint: bids barely above cost to win volume. Starves late if greedy.
  function sprintBid(state) {
    if (state.capacityLeft < state.order.size) return null;
    if (tooThin(state, 1.2)) return null;
    var late = state.ordersLeft <= 6;
    return clampBid(state, state.order.cost + (late ? 2 : 3));
  }
  // Sprint v2: same hunger, but skips fat orders early to save capacity.
  function sprintV2Bid(state) {
    var o = state.order;
    if (state.capacityLeft < o.size) return null;
    if (o.size >= 4 && state.ordersLeft > 14 && density(state) < 1.8) return null;
    if (tooThin(state, 1.2)) return null;
    return clampBid(state, o.cost + (density(state) >= 2.5 ? 4 : state.ordersLeft <= 6 ? 2 : 3));
  }

  // Marge: bids for margin — asks ~75% of the ceiling, wins less, earns more.
  function margeBid(state) {
    var o = state.order;
    if (marginRoom(state) < 4 || tooThin(state, 1.1)) return null; // not worth the capacity
    return clampBid(state, o.cost + Math.ceil(marginRoom(state) * 0.62));
  }

  // Taktik v1: adapts to remaining capacity vs orders left, crudely.
  function taktikV1Bid(state) {
    var o = state.order;
    if (tooThin(state, 1.0)) return null;
    var pressure = state.capacityLeft / Math.max(1, state.ordersLeft); // units per order
    var share = pressure > 1.1 ? 0.25 : pressure > 0.7 ? 0.45 : 0.65;
    return clampBid(state, o.cost + Math.max(1, Math.round(marginRoom(state) * share)));
  }
  // Taktik v2: prices capacity scarcity + order value density; passes on
  // low profit-per-unit orders while capacity is the bottleneck.
  function taktikV2Bid(state) {
    var o = state.order;
    var room = marginRoom(state);
    var profitPerUnitAtCeiling = room / o.size;
    var pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
    if (tooThin(state, 1.25)) return null;
    if (pressure < 0.8 && profitPerUnitAtCeiling < 1.5 && state.ordersLeft > 5) return null;
    var share = pressure > 1.2 ? 0.45 : pressure > 0.85 ? 0.55 : pressure > 0.55 ? 0.65 : 0.75;
    if (profitPerUnitAtCeiling >= 2.4) share -= 0.1; // fight harder for juicy orders
    return clampBid(state, o.cost + Math.max(1, Math.round(room * share)));
  }

  // Zufall-fix: seeded pseudo-random bid in the valid range. Same seed,
  // same "random" bids — the determinism canary.
  function zufallBid(state) {
    var o = state.order;
    if (state.capacityLeft < o.size) return null;
    var r = rng.seededFloat(state.seed, 'zufall-fix:' + state.leg + ':' + state.seat, o.index);
    if (r < 0.12 || tooThin(state, 0.8)) return null;
    return clampBid(state, o.cost + 1 + Math.floor(Math.pow(r, 0.8) * Math.max(1, marginRoom(state))));
  }

  // Sniper: passes almost everything, pounces on high profit-per-unit orders.
  function sniperBid(state) {
    var o = state.order;
    var density = marginRoom(state) / o.size;
    var endgame = state.ordersLeft <= 4;
    if (!endgame && density < 1.9) return null;
    return clampBid(state, o.cost + Math.max(1, Math.round(marginRoom(state) * (endgame ? 0.25 : 0.35))));
  }

  // Ledger: expected-value accountant. Bids the price where win chance
  // (modelled from revealed history) times profit is maximal.
  function ledgerBid(state) {
    var o = state.order;
    if (tooThin(state, 1.15)) return null;
    var past = state.history.filter(function (h) { return h.winnerBid != null; });
    var typical = past.length
      ? past.reduce(function (s, h) { return s + (h.winnerBid - h.cost) / Math.max(1, h.ceiling - h.cost); }, 0) / past.length
      : 0.45;
    var share = Math.max(0.35, Math.min(0.85, typical + 0.05));
    if (state.capacityLeft / Math.max(1, state.ordersLeft) < 0.6) share += 0.15;
    return clampBid(state, o.cost + Math.max(1, Math.round(marginRoom(state) * share)));
  }

  var BOTS = [
    { id: 'sprint',    name: 'Sprint',     family: 'Sprint', version: 'v1', color: '#22d3ee', tagline: 'Bids low, wins volume',        bid: sprintBid },
    { id: 'sprint-v2', name: 'Sprint v2',  family: 'Sprint', version: 'v2', color: '#67e8f9', tagline: 'Volume, but saves capacity',   bid: sprintV2Bid },
    { id: 'marge',     name: 'Marge',      family: 'Marge',  version: 'v1', color: '#f472b6', tagline: 'Bids for margin, not wins',    bid: margeBid },
    { id: 'taktik-v1', name: 'Taktik v1',  family: 'Taktik', version: 'v1', color: '#a78bfa', tagline: 'Adapts to capacity left',      bid: taktikV1Bid },
    { id: 'taktik-v2', name: 'Taktik v2',  family: 'Taktik', version: 'v2', color: '#facc15', tagline: 'Prices scarcity + density',    bid: taktikV2Bid },
    { id: 'zufall',    name: 'Zufall-fix', family: 'Zufall', version: 'v1', color: '#4ade80', tagline: 'Seeded pseudo-random',         bid: zufallBid },
    { id: 'sniper',    name: 'Sniper',     family: 'Sniper', version: 'v1', color: '#fb923c', tagline: 'Waits, then pounces',          bid: sniperBid },
    { id: 'ledger',    name: 'Ledger',     family: 'Ledger', version: 'v1', color: '#94a3b8', tagline: 'Expected-value accountant',    bid: ledgerBid }
  ];

  function botById(id) {
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].id === id) return BOTS[i];
    return BOTS[0];
  }
  // The six headline bots used for the leaderboard round-robin.
  var LEAGUE_BOT_IDS = ['sprint', 'marge', 'taktik-v2', 'zufall', 'sniper', 'ledger'];

  BA.bots = { BOTS: BOTS, botById: botById, LEAGUE_BOT_IDS: LEAGUE_BOT_IDS, clampBid: clampBid };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA.bots;
})(typeof window !== 'undefined' ? window : globalThis);
