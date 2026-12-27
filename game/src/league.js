// league.js — leaderboard round-robin and version comparison.
// Both are built only from runDuel(), so every number on screen can be
// replayed from its seed. League points: 3 per win, 1 per draw.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};
  var bots = BA.bots || (typeof require !== 'undefined' ? require('./bots.js') : null);
  var engine = BA.engine || (typeof require !== 'undefined' ? require('./duel-engine.js') : null);

  /**
   * Round-robin: every pair meets on `seedsPerPair` seeds. Each duel
   * already plays both seat orders (leg 2 swaps seats), so no bot keeps
   * the tie-break advantage. Returns ranked rows + the match matrix.
   */
  function roundRobin(botIds, baseSeed, seedsPerPair) {
    seedsPerPair = seedsPerPair || 5;
    var rows = {};
    botIds.forEach(function (id) {
      rows[id] = { botId: id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 };
    });
    var matrix = {}; // matrix[a][b] = {wins, draws, losses} from a's view
    botIds.forEach(function (a) { matrix[a] = {}; botIds.forEach(function (b) { matrix[a][b] = { wins: 0, draws: 0, losses: 0 }; }); });

    for (var i = 0; i < botIds.length; i++) {
      for (var j = i + 1; j < botIds.length; j++) {
        for (var s = 0; s < seedsPerPair; s++) {
          var seed = baseSeed + s * 7919 + i * 104729 + j * 1299709;
          var log = engine.runDuel(seed, botIds[i], botIds[j]);
          record(rows[botIds[i]], log.totalA, log.totalB);
          record(rows[botIds[j]], log.totalB, log.totalA);
          if (log.winnerBotId === botIds[i]) { matrix[botIds[i]][botIds[j]].wins++; matrix[botIds[j]][botIds[i]].losses++; }
          else if (log.winnerBotId === botIds[j]) { matrix[botIds[j]][botIds[i]].wins++; matrix[botIds[i]][botIds[j]].losses++; }
          else { matrix[botIds[i]][botIds[j]].draws++; matrix[botIds[j]][botIds[i]].draws++; }
        }
      }
    }
    function record(row, mine, theirs) {
      row.played++; row.scoreFor += mine; row.scoreAgainst += theirs;
      if (mine > theirs) { row.wins++; row.points += 3; }
      else if (mine === theirs) { row.draws++; row.points += 1; }
      else row.losses++;
    }
    var ranked = botIds.map(function (id) {
      var r = rows[id];
      r.avgScore = r.played ? r.scoreFor / r.played : 0;
      r.diff = r.scoreFor - r.scoreAgainst;
      return r;
    }).sort(function (a, b) {
      return b.points - a.points || b.diff - a.diff || b.avgScore - a.avgScore;
    });
    return { rows: ranked, matrix: matrix, seedsPerPair: seedsPerPair, baseSeed: baseSeed };
  }

  /**
   * Version comparison: bot X and bot Y face the same three opponents on
   * the same seeds. Returns per-opponent totals, the overall delta, and
   * every order where the outcome changed between the two versions.
   */
  function compareVersions(botXId, botYId, opponentIds, seeds) {
    var perOpponent = opponentIds.map(function (oppId) {
      var xScore = 0, yScore = 0, oppVsX = 0, oppVsY = 0, xWins = 0, yWins = 0;
      var changed = [];
      seeds.forEach(function (seed) {
        var logX = engine.runDuel(seed, botXId, oppId);
        var logY = engine.runDuel(seed, botYId, oppId);
        xScore += logX.totalA; oppVsX += logX.totalB;
        yScore += logY.totalA; oppVsY += logY.totalB;
        if (logX.winnerBotId === botXId) xWins++;
        if (logY.winnerBotId === botYId) yWins++;
        changed = changed.concat(changedOrders(logX, logY, botXId, botYId, oppId, seed));
      });
      return {
        opponentId: oppId, xScore: xScore, yScore: yScore,
        oppVsX: oppVsX, oppVsY: oppVsY, xWins: xWins, yWins: yWins,
        delta: yScore - xScore, changed: changed
      };
    });
    var totals = perOpponent.reduce(function (t, p) {
      t.xScore += p.xScore; t.yScore += p.yScore; t.changed += p.changed.length; return t;
    }, { xScore: 0, yScore: 0, changed: 0 });
    totals.delta = totals.yScore - totals.xScore;
    return { botXId: botXId, botYId: botYId, seeds: seeds, perOpponent: perOpponent, totals: totals };
  }

  // Orders (same seed, same opponent) where swapping X for Y flipped the
  // winner or changed the profit the version under test earned.
  function changedOrders(logX, logY, botXId, botYId, oppId, seed) {
    var out = [];
    var stepsX = engine.duelSteps(logX), stepsY = engine.duelSteps(logY);
    for (var i = 0; i < stepsX.length; i++) {
      var rx = stepsX[i], ry = stepsY[i];
      var xWon = rx.winnerBotId === botXId, yWon = ry.winnerBotId === botYId;
      var xProfit = xWon ? rx.profit : 0, yProfit = yWon ? ry.profit : 0;
      if (xWon !== yWon || xProfit !== yProfit) {
        out.push({
          seed: seed, opponentId: oppId, leg: rx.leg, index: rx.index,
          size: rx.size, ceiling: rx.ceiling,
          xBid: bidOf(rx, botXId), yBid: bidOf(ry, botYId), oppBidX: bidOf(rx, oppId), oppBidY: bidOf(ry, oppId),
          xOutcome: xWon ? 'won +' + xProfit : 'lost', yOutcome: yWon ? 'won +' + yProfit : 'lost',
          swing: yProfit - xProfit
        });
      }
    }
    return out.sort(function (a, b) { return Math.abs(b.swing) - Math.abs(a.swing); });
  }
  function bidOf(record, botId) {
    for (var i = 0; i < record.bids.length; i++) if (record.bids[i].botId === botId) return record.bids[i].bid;
    return null;
  }

  BA.league = { roundRobin: roundRobin, compareVersions: compareVersions, changedOrders: changedOrders };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA.league;
})(typeof window !== 'undefined' ? window : globalThis);
