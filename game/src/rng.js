// rng.js — deterministic randomness for BotArena.
// Everything in a duel derives from one integer seed, so the same seed
// always rebuilds the same 30 orders, the same bids and the same log hash.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};

  /** mulberry32: tiny fast seeded PRNG, returns floats in [0, 1). */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** FNV-1a 32-bit hash of a string, as 8 hex chars. Used for log hashes. */
  function hashString(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  /** A stable per-bot, per-order random float (for the Zufall-fix bot). */
  function seededFloat(seed, salt, index) {
    var h = parseInt(hashString(seed + ':' + salt + ':' + index), 16);
    return mulberry32(h)();
  }

  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  /**
   * The 30 delivery orders for a seed. Size 1-5 units, price ceiling
   * 8-28 points, always at least cost+2 so a valid bid exists.
   */
  function generateOrders(seed) {
    var rand = mulberry32(seed);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rand() * 5);
      var cost = size * COST_PER_UNIT;
      var headroom = 2 + Math.floor(rand() * 11); // profit pool above cost
      var ceiling = Math.max(8, Math.min(28, cost + headroom));
      if (ceiling <= cost + 1) ceiling = cost + 2;
      orders.push({ index: i, size: size, cost: cost, ceiling: ceiling });
    }
    return orders;
  }

  BA.rng = {
    mulberry32: mulberry32,
    hashString: hashString,
    seededFloat: seededFloat,
    generateOrders: generateOrders,
    ORDERS_PER_DUEL: ORDERS_PER_DUEL,
    START_CAPACITY: START_CAPACITY,
    COST_PER_UNIT: COST_PER_UNIT
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA.rng;
})(typeof window !== 'undefined' ? window : globalThis);
