// duel-engine.js — the sealed-bid duel rules, exactly as briefed.
// 30 orders, each bot starts a leg with 24 capacity, cost is 3/unit.
// A bid is valid only if cost < bid <= ceiling and capacity suffices.
// Lowest valid bid wins; ties go to the fixed seat priority (seat 1).
// The winner spends capacity and earns bid - cost. The whole 30-order
// sequence is then played again with seats swapped; higher total wins.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};
  var rng = BA.rng || (typeof require !== 'undefined' ? require('./rng.js') : null);
  var bots = BA.bots || (typeof require !== 'undefined' ? require('./bots.js') : null);

  /** Why a bid counts or not. Returns {valid, reason}. */
  function validateBid(bid, order, capacityLeft) {
    if (bid == null) return { valid: false, reason: 'passed' };
    if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer' };
    if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity' };
    if (bid <= order.cost) return { valid: false, reason: 'at or below cost (' + order.cost + ')' };
    if (bid > order.ceiling) return { valid: false, reason: 'above ceiling (' + order.ceiling + ')' };
    return { valid: true, reason: 'valid' };
  }

  /**
   * Play one leg: seat1Bot and seat2Bot bid on the same 30 orders.
   * Returns per-order records with both bids revealed after the fact.
   */
  function playLeg(seed, orders, seat1Bot, seat2Bot, leg) {
    var cap = [rng.START_CAPACITY, rng.START_CAPACITY];
    var score = [0, 0];
    var history = [];
    var records = orders.map(function (order, i) {
      var pair = [seat1Bot, seat2Bot];
      var bids = pair.map(function (bot, seat) {
        var state = {
          order: order, capacityLeft: cap[seat], score: score[seat],
          ordersLeft: orders.length - i, seat: seat + 1, leg: leg,
          seed: seed, history: history.slice()
        };
        var raw = bot.bid(state);
        var verdict = validateBid(raw, order, cap[seat]);
        return { botId: bot.id, seat: seat + 1, bid: raw == null ? null : raw, valid: verdict.valid, reason: verdict.reason };
      });
      var winnerSeat = null, why;
      var v = bids.filter(function (b) { return b.valid; });
      if (v.length === 0) {
        why = 'No valid bid — order unfilled. ' +
          bids.map(function (b) { return bots.botById(b.botId).name + ' ' + b.reason; }).join('; ') + '.';
      } else if (v.length === 1) {
        winnerSeat = v[0].seat;
        var loser = bids[winnerSeat === 1 ? 1 : 0];
        why = bots.botById(v[0].botId).name + ' wins unopposed: the only valid bid (' + v[0].bid +
          '); ' + bots.botById(loser.botId).name + ' ' + loser.reason + '.';
      } else if (bids[0].bid === bids[1].bid) {
        winnerSeat = 1; // fixed seat priority
        why = 'Equal bids at ' + bids[0].bid + ' — seat priority gives it to seat 1 (' +
          seat1Bot.name + ').';
      } else {
        winnerSeat = bids[0].bid < bids[1].bid ? 1 : 2;
        var w = bids[winnerSeat - 1], l = bids[winnerSeat === 1 ? 1 : 0];
        why = bots.botById(w.botId).name + ' underbids ' + l.bid + ' with ' + w.bid +
          ' and pockets ' + (w.bid - order.cost) + ' profit.';
      }
      var profit = 0;
      if (winnerSeat) {
        profit = bids[winnerSeat - 1].bid - order.cost;
        cap[winnerSeat - 1] -= order.size;
        score[winnerSeat - 1] += profit;
      }
      var record = {
        leg: leg, index: order.index, size: order.size, cost: order.cost,
        ceiling: order.ceiling, bids: bids, winnerSeat: winnerSeat,
        winnerBotId: winnerSeat ? bids[winnerSeat - 1].botId : null,
        winnerBid: winnerSeat ? bids[winnerSeat - 1].bid : null,
        profit: profit, why: why,
        capacityAfter: cap.slice(), scoreAfter: score.slice()
      };
      history.push(record);
      return record;
    });
    return { leg: leg, seat1BotId: seat1Bot.id, seat2BotId: seat2Bot.id, records: records, score: score, capacityLeft: cap };
  }

  /**
   * A full duel: leg 1 as seated, leg 2 with seats swapped, same orders.
   * Deterministic: same seed + same bots => byte-identical log + hash.
   */
  function runDuel(seed, botAId, botBId) {
    seed = Math.floor(Math.abs(seed)) % 1000000000;
    var botA = bots.botById(botAId), botB = bots.botById(botBId);
    var orders = rng.generateOrders(seed);
    var leg1 = playLeg(seed, orders, botA, botB, 1);
    var leg2 = playLeg(seed, orders, botB, botA, 2);
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var log = {
      format: 'botarena-duel/1', seed: seed, botA: botA.id, botB: botB.id,
      orders: orders, legs: [leg1, leg2],
      totalA: totalA, totalB: totalB,
      winnerBotId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id)
    };
    log.hash = duelLogHash(log);
    return log;
  }

  /** Short hash of the canonical duel log (seed + every bid + outcome). */
  function duelLogHash(log) {
    var canonical = [log.seed, log.botA, log.botB].join('|') + '::' +
      log.legs.map(function (leg) {
        return leg.records.map(function (r) {
          return [r.index, r.size, r.ceiling,
            r.bids[0].bid == null ? 'x' : r.bids[0].bid,
            r.bids[1].bid == null ? 'x' : r.bids[1].bid,
            r.winnerSeat || 0, r.profit].join(',');
        }).join(';');
      }).join('::') + '::' + log.totalA + '-' + log.totalB;
    return rng.hashString(canonical);
  }

  /** Flatten a duel into 60 steps (leg 1 orders, then leg 2) for playback. */
  function duelSteps(log) {
    var steps = [];
    log.legs.forEach(function (leg) {
      leg.records.forEach(function (r) { steps.push(r); });
    });
    return steps;
  }

  /** Running totals for botA/botB after step n (0-based, inclusive). */
  function totalsAfterStep(log, n) {
    var a = 0, b = 0, capA = rng.START_CAPACITY, capB = rng.START_CAPACITY;
    var steps = duelSteps(log);
    for (var i = 0; i <= Math.min(n, steps.length - 1); i++) {
      var r = steps[i];
      if (r.winnerBotId === log.botA) a += r.profit;
      if (r.winnerBotId === log.botB) b += r.profit;
      if (i === n || (r.leg === 1 && steps[n] && steps[n].leg === 2 && r.index === 29)) {
        // capacity shown is for the leg currently on screen
      }
    }
    var cur = steps[Math.max(0, Math.min(n, steps.length - 1))];
    if (cur) {
      var seatOfA = cur.leg === 1 ? 1 : 2;
      capA = cur.capacityAfter[seatOfA - 1];
      capB = cur.capacityAfter[seatOfA === 1 ? 1 : 0];
    }
    return { totalA: a, totalB: b, capacityA: capA, capacityB: capB };
  }

  BA.engine = {
    validateBid: validateBid, playLeg: playLeg, runDuel: runDuel,
    duelLogHash: duelLogHash, duelSteps: duelSteps, totalsAfterStep: totalsAfterStep
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA.engine;
})(typeof window !== 'undefined' ? window : globalThis);
