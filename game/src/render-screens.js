// render-screens.js — replay explanation, leaderboard and version
// comparison rendering. All numbers come from league.js / duel-engine.js;
// this file only turns them into readable evidence.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};
  var bots = BA.bots, engine = BA.engine;
  var esc = BA.renderArena.esc;

  function botName(id) { return bots.botById(id).name; }
  function botDot(id) {
    return '<span class="bot-dot" style="background:' + bots.botById(id).color + '"></span>';
  }

  /** Replay "why" panel: bid-by-bid validity + the deciding rule. */
  function renderWhy(el, log, stepIndex) {
    var r = engine.duelSteps(log)[stepIndex];
    var rows = r.bids.map(function (b) {
      var bot = bots.botById(b.botId);
      var tied = r.bids[0].valid && r.bids[1].valid && r.bids[0].bid === r.bids[1].bid;
      var outcome = r.winnerSeat === b.seat
        ? '<span class="ok">🏆 wins · +' + r.profit + ' profit · −' + r.size + ' capacity</span>'
        : (b.valid
            ? (tied ? 'valid, tied — loses seat priority' : 'valid, but not the lowest')
            : '<span class="bad">✗ ' + esc(b.reason) + '</span>');
      return '<tr><td>' + botDot(b.botId) + '<strong>' + esc(bot.name) + '</strong></td>' +
        '<td>Seat ' + b.seat + (b.seat === 1 ? ' (tie-break)' : '') + '</td>' +
        '<td><strong>' + (b.bid == null ? 'PASS' : b.bid) + '</strong></td>' +
        '<td>' + (b.valid ? '<span class="ok">valid</span>' : '<span class="bad">invalid</span>') + '</td>' +
        '<td>' + outcome + '</td></tr>';
    }).join('');
    // The one rule that decided this order, in big type: a replay exists
    // to answer "why did I lose that one?" at a glance.
    var tied = r.bids[0].valid && r.bids[1].valid && r.bids[0].bid === r.bids[1].bid;
    var validCount = r.bids.filter(function (b) { return b.valid; }).length;
    var deciding = tied
      ? '⚖️ Tied bids — seat priority decides'
      : validCount === 2 ? '⬇️ Lowest valid bid wins'
      : validCount === 1 ? '☝️ Only one valid bid'
      : '🚫 No valid bid — order unfilled';
    var finalText = log.winnerBotId
      ? esc(botName(log.winnerBotId)) + ' won the duel ' + log.totalA + '–' + log.totalB
      : 'Duel drawn ' + log.totalA + '–' + log.totalB;
    el.innerHTML =
      '<div class="replay-ribbon"><span>⏪ REPLAY</span><span>seed <strong>' + log.seed +
      '</strong></span><span>log <strong>#' + log.hash + '</strong></span>' +
      '<span>step ' + (stepIndex + 1) + '/60</span><span class="replay-final">final: ' + finalText + '</span></div>' +
      '<div class="deciding-rule">' + deciding + '</div>' +
      '<table><tr><th>BOT</th><th>SEAT</th><th>BID</th><th>VALID?</th><th>OUTCOME</th></tr>' + rows + '</table>' +
      '<p class="explain">' + esc(r.why) + ' Order: ' + r.size + ' units, cost ' + r.cost +
      ' (3/unit), ceiling ' + r.ceiling + '. A bid must be above cost and at or below the ceiling; ' +
      'the lowest valid bid wins and earns bid − cost.</p>';
  }

  /** Leaderboard: podium, ranked table, head-to-head matrix. */
  function renderLeague(podiumEl, tableEl, matrixEl, league) {
    var medals = ['🥇', '🥈', '🥉'];
    var order = [league.rows[1], league.rows[0], league.rows[2]]; // silver, gold, bronze
    podiumEl.innerHTML = order.map(function (row, i) {
      var rank = i === 1 ? 0 : i === 0 ? 1 : 2;
      var bot = bots.botById(row.botId);
      return '<div class="podium-slot' + (rank === 0 ? ' first' : '') + '">' +
        '<div class="medal">' + medals[rank] + '</div>' +
        '<div class="p-name" style="color:' + bot.color + '">' + esc(bot.name) + '</div>' +
        '<div class="p-pts">' + row.points + ' league pts</div>' +
        '<div class="p-sub">' + row.wins + 'W · ' + row.draws + 'D · ' + row.losses + 'L · avg ' +
        row.avgScore.toFixed(1) + ' pts/duel</div></div>';
    }).join('');

    tableEl.innerHTML = '<h3>🏆 League table — ' + league.rows[0].played + ' duels each, ' +
      league.seedsPerPair + ' seeds per pair, both seat orders</h3>' +
      '<table class="league"><tr><th>BOT</th><th>P</th><th>W</th><th>D</th><th>L</th>' +
      '<th>PTS</th><th>AVG SCORE</th><th>DIFF</th></tr>' +
      league.rows.map(function (row, i) {
        return '<tr' + (i === 0 ? ' class="champion"' : '') + '><td>' + (i + 1) + '. ' +
          botDot(row.botId) + '<strong>' + esc(botName(row.botId)) + '</strong></td>' +
          '<td>' + row.played + '</td><td>' + row.wins + '</td><td>' + row.draws + '</td><td>' + row.losses + '</td>' +
          '<td><strong>' + row.points + '</strong></td><td>' + row.avgScore.toFixed(1) + '</td>' +
          '<td>' + (row.diff > 0 ? '+' : '') + row.diff + '</td></tr>';
      }).join('') + '</table>';

    var ids = league.rows.map(function (r) { return r.botId; });
    matrixEl.innerHTML = '<h3>⚔️ Head-to-head (wins–draws–losses)</h3>' +
      '<table class="matrix"><tr><th></th>' +
      ids.map(function (id) { return '<th>' + esc(botName(id).replace('Zufall-fix','Zufall')) + '</th>'; }).join('') + '</tr>' +
      ids.map(function (a) {
        return '<tr><th>' + botDot(a) + esc(botName(a).replace('Zufall-fix','Zufall')) + '</th>' +
          ids.map(function (b) {
            if (a === b) return '<td class="self">—</td>';
            var m = league.matrix[a][b];
            var cls = m.wins > m.losses ? ' class="cell-win"' : m.wins < m.losses ? ' class="cell-loss"' : '';
            return '<td' + cls + '>' + m.wins + '–' + m.draws + '–' + m.losses + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</table>' +
      '<p class="matrix-note">Base seed ' + league.baseSeed + ' — every duel above replays from its seed in the Replay screen.</p>';
  }

  /** Version comparison: delta hero, per-opponent bars, changed orders. */
  function renderCompare(heroEl, tableEl, changedEl, cmp) {
    var x = bots.botById(cmp.botXId), y = bots.botById(cmp.botYId);
    var d = cmp.totals.delta;
    heroEl.innerHTML = '<div class="compare-hero">' +
      '<div class="delta ' + (d >= 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + d + '</div>' +
      '<div class="delta-sub"><strong style="color:' + y.color + '">' + esc(y.name) + '</strong> vs ' +
      '<strong style="color:' + x.color + '">' + esc(x.name) + '</strong> — total score ' +
      cmp.totals.yScore + ' vs ' + cmp.totals.xScore + ' against the same 3 opponents on the same ' +
      cmp.seeds.length + ' seeds (' + cmp.seeds.join(', ') + ') · ' + cmp.totals.changed + ' orders changed outcome</div></div>';

    var maxScore = Math.max.apply(null, cmp.perOpponent.flatMap(function (p) { return [p.xScore, p.yScore]; }).concat([1]));
    tableEl.innerHTML = '<h3>🧬 Same opponents, same seeds — only the version changed</h3>' +
      cmp.perOpponent.map(function (p) {
        return '<p style="margin:14px 0 4px"><strong>vs ' + esc(botName(p.opponentId)) + '</strong> · ' +
          'duels won: ' + esc(x.name) + ' ' + p.xWins + ' · ' + esc(y.name) + ' ' + p.yWins +
          ' · delta <span class="swing ' + (p.delta >= 0 ? 'up' : 'down') + '">' +
          (p.delta > 0 ? '+' : '') + p.delta + '</span></p>' +
          bar(x, p.xScore, maxScore) + bar(y, p.yScore, maxScore);
      }).join('');
    function bar(bot, val, max) {
      return '<div class="bar-compare"><span class="who" style="color:' + bot.color + '">' + esc(bot.name) + '</span>' +
        '<span class="track"><span class="fill" style="display:block;width:' + Math.round(val / max * 100) +
        '%;background:' + bot.color + '"></span></span><span class="val">' + val + '</span></div>';
    }

    var allChanged = cmp.perOpponent.flatMap(function (p) { return p.changed; })
      .sort(function (a, b) { return Math.abs(b.swing) - Math.abs(a.swing); });
    changedEl.innerHTML = '<h3>🔀 Orders where the result changed (' + allChanged.length + ') — biggest swings, click to replay</h3>' +
      (allChanged.length
        ? '<ul class="changed-list">' + allChanged.slice(0, 6).map(function (c) {
            return '<li class="changed-order" title="Open this order in Replay" data-seed="' + c.seed +
              '" data-opp="' + c.opponentId + '" data-leg="' + c.leg + '" data-index="' + c.index +
              '"><span class="swing ' + (c.swing >= 0 ? 'up' : 'down') + '">' +
              (c.swing > 0 ? '+' : '') + c.swing + '</span> · seed ' + c.seed + ' vs ' + esc(botName(c.opponentId)) +
              ', leg ' + c.leg + ' order ' + (c.index + 1) + ' (' + c.size + 'u, ceiling ' + c.ceiling + '): ' +
              esc(x.name) + ' bid ' + (c.xBid == null ? 'PASS' : c.xBid) + ' → ' + c.xOutcome + '; ' +
              esc(y.name) + ' bid ' + (c.yBid == null ? 'PASS' : c.yBid) + ' → ' + c.yOutcome + '</li>';
          }).join('') + '</ul>'
        : '<p>No order changed outcome — the two versions bid identically on these seeds.</p>');
  }

  BA.renderScreens = { renderWhy: renderWhy, renderLeague: renderLeague, renderCompare: renderCompare };
})(typeof window !== 'undefined' ? window : globalThis);
