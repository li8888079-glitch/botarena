// render-arena.js — draws one duel step as the big arena stage:
// two bot cards facing off over the current delivery order.
// The same renderer powers the live duel and the replay screen, so a
// replayed order looks exactly like it did live.
(function (root) {
  'use strict';
  var BA = root.BotArena = root.BotArena || {};
  var bots = BA.bots, engine = BA.engine, rng = BA.rng;

  var FACES = {
    'sprint': '🤖', 'sprint-v2': '🦾', 'marge': '🤑', 'taktik-v1': '🧠',
    'taktik-v2': '♟️', 'zufall': '🎲', 'sniper': '🎯', 'ledger': '🧮'
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function botCard(bot, seat, bidInfo, isWinner, score, capacity, ordersWon, isTie) {
    var bidHtml, note = '';
    if (bidInfo.bid == null) {
      bidHtml = '<div class="bid-bubble pass"><span class="bid-label">SEALED BID</span>' +
        '<span class="bid-value">PASS</span></div>';
      note = bidInfo.reason === 'passed' ? 'chose not to bid' : esc(bidInfo.reason);
    } else {
      bidHtml = '<div class="bid-bubble' + (bidInfo.valid ? '' : ' invalid') + '">' +
        '<span class="bid-label">SEALED BID</span><span class="bid-value">' + bidInfo.bid + '</span></div>';
      if (!bidInfo.valid) note = '✗ invalid — ' + esc(bidInfo.reason);
      else if (isWinner) note = '<span class="good">✓ ' + (isTie ? 'tied — seat priority' : 'lowest valid bid') + '</span>';
    }
    var capPct = Math.max(0, Math.round(capacity / rng.START_CAPACITY * 100));
    return '<div class="bot-card ' + (isWinner ? 'winner' : 'loser') + '" style="--bot-color:' + bot.color + '">' +
      '<span class="seat-tag">SEAT ' + seat + '</span>' +
      (isWinner ? '<span class="win-tag">🏆 WINS ORDER</span>' : '') +
      '<div class="bot-face">' + (FACES[bot.id] || '🤖') + '</div>' +
      '<div class="bot-name">' + esc(bot.name) + '</div>' +
      '<div class="bot-tagline">' + esc(bot.tagline) + '</div>' +
      bidHtml + '<div class="bid-note">' + note + '</div>' +
      '<div class="score-row">' +
        '<div><div class="num">' + score + '</div><div class="lbl">SCORE</div></div>' +
        '<div><div class="num won-num">' + ordersWon + '</div><div class="lbl">ORDERS WON</div></div>' +
      '</div>' +
      '<div class="capacity-bar"><div class="capacity-fill" style="width:' + capPct + '%"></div></div>' +
      '<div class="capacity-text">🔋 ' + capacity + ' / ' + rng.START_CAPACITY + ' capacity left</div>' +
      '</div>';
  }

  /**
   * Render step `stepIndex` (0..59) of a duel log into `el`.
   * Left card is always bot A, right card bot B; seat tags show who
   * holds the tie-break seat in the current leg.
   */
  function renderStage(el, log, stepIndex) {
    var steps = engine.duelSteps(log);
    var r = steps[stepIndex];
    var totals = engine.totalsAfterStep(log, stepIndex);
    var botA = bots.botById(log.botA), botB = bots.botById(log.botB);
    var bidOf = function (botId) {
      return r.bids.filter(function (b) { return b.botId === botId; })[0];
    };
    var seatOfA = r.leg === 1 ? 1 : 2;
    var isTie = r.bids[0].valid && r.bids[1].valid && r.bids[0].bid === r.bids[1].bid;
    var wonA = 0, wonB = 0;
    for (var k = 0; k <= stepIndex; k++) {
      if (steps[k].winnerBotId === log.botA) wonA++;
      if (steps[k].winnerBotId === log.botB) wonB++;
    }
    // Per-leg score so far (never peeks at orders not yet played).
    var legScore = [{ a: 0, b: 0 }, { a: 0, b: 0 }];
    for (var m = 0; m <= stepIndex; m++) {
      var st = steps[m];
      if (st.winnerBotId === log.botA) legScore[st.leg - 1].a += st.profit;
      if (st.winnerBotId === log.botB) legScore[st.leg - 1].b += st.profit;
    }
    var legChips = [1, 2].map(function (legNo) {
      if (legNo > r.leg) return '<span class="leg-chip pending">LEG 2 · seats swap ⇄</span>';
      var cls = legNo === r.leg && stepIndex < legNo * 30 - 1 ? 'live' : 'done';
      return '<span class="leg-chip ' + cls + '">LEG ' + legNo + ' · ' +
        legScore[legNo - 1].a + '–' + legScore[legNo - 1].b + '</span>';
    }).join('');
    var winnerBot = r.winnerBotId ? bots.botById(r.winnerBotId) : null;
    var isFinal = stepIndex === steps.length - 1;
    var verdict = isFinal
      ? (log.winnerBotId
          ? '🏆 <span style="color:' + bots.botById(log.winnerBotId).color + '">' +
            esc(bots.botById(log.winnerBotId).name) + '</span> wins the duel ' +
            log.totalA + '–' + log.totalB
          : '🤝 Duel drawn ' + log.totalA + '–' + log.totalB)
      : winnerBot
        ? '<span style="color:' + winnerBot.color + '">' + esc(winnerBot.name) + '</span> takes it ' +
          '<span class="profit">+' + r.profit + ' profit</span>'
        : 'Nobody takes it — order unfilled';
    var units = '';
    for (var i = 0; i < r.size; i++) units += '📦';
    var finalNote = isFinal ? ' · FINAL' : '';
    el.innerHTML = '<div class="stage">' +
      botCard(botA, seatOfA, bidOf(log.botA), r.winnerBotId === log.botA, totals.totalA, totals.capacityA, wonA, isTie) +
      '<div class="order-card">' +
        '<div class="order-kicker">DELIVERY ORDER ' + (r.index + 1) + ' / 30</div>' +
        '<div class="order-title">' + r.size + (r.size === 1 ? ' unit' : ' units') + '</div>' +
        '<div class="order-units">' + units + '</div>' +
        '<div class="order-facts">' +
          '<div class="fact ceiling"><div class="num">' + r.ceiling + '</div><div class="lbl">CEILING</div></div>' +
          '<div class="fact cost"><div class="num">' + r.cost + '</div><div class="lbl">COST</div></div>' +
          '<div class="fact pool"><div class="num">' + (r.ceiling - r.cost) + '</div><div class="lbl">PROFIT POOL</div></div>' +
        '</div>' +
        '<div class="verdict">' + verdict + '</div>' +
        '<p class="why-line">' + esc(r.why) + '</p>' +
        '<div class="leg-chips">' + legChips + '</div>' +
        '<div class="leg-banner">LEG ' + r.leg + ' OF 2 · ' +
          (r.leg === 1 ? 'SEATS AS DRAWN' : 'SEATS SWAPPED') +
          ' · SEED <strong>' + log.seed + '</strong> · LOG <strong>#' + log.hash + '</strong>' + finalNote + '</div>' +
      '</div>' +
      botCard(botB, seatOfA === 1 ? 2 : 1, bidOf(log.botB), r.winnerBotId === log.botB, totals.totalB, totals.capacityB, wonB, isTie) +
      '</div>';
  }

  /** 60-bar timeline: bar height = profit, colour = order winner. */
  function renderTimeline(el, log, stepIndex, onPick) {
    var steps = engine.duelSteps(log);
    var botA = bots.botById(log.botA), botB = bots.botById(log.botB);
    el.innerHTML = '<div class="timeline-legend">' +
      '<span><i style="background:' + botA.color + '"></i>' + esc(botA.name) + ' won</span>' +
      '<span><i style="background:' + botB.color + '"></i>' + esc(botB.name) + ' won</span>' +
      '<span><i style="background:#47508a"></i>unfilled</span>' +
      '<span class="timeline-legend-note">bar height = profit · leg 1 ⇄ leg 2 (seats swapped) · click a bar to jump</span>' +
      '</div><div class="timeline-bars"></div>';
    var barsEl = el.querySelector('.timeline-bars');
    steps.forEach(function (r, i) {
      if (i === 30) {
        var gap = document.createElement('div');
        gap.className = 'leg-gap'; gap.textContent = '⇄';
        gap.title = 'Leg 2 — seats swapped';
        barsEl.appendChild(gap);
      }
      var bar = document.createElement('div');
      bar.className = 'bar' + (i === stepIndex ? ' current' : '') + (r.leg === 2 ? ' leg2' : '');
      bar.style.height = (10 + r.profit * 4) + 'px';
      bar.style.background = r.winnerBotId === log.botA ? botA.color
        : r.winnerBotId === log.botB ? botB.color : '#47508a';
      bar.title = 'Leg ' + r.leg + ' order ' + (r.index + 1) + ': ' +
        (r.winnerBotId ? bots.botById(r.winnerBotId).name + ' +' + r.profit : 'unfilled');
      bar.addEventListener('click', function () { onPick(i); });
      barsEl.appendChild(bar);
    });
  }

  BA.renderArena = { renderStage: renderStage, renderTimeline: renderTimeline, esc: esc, FACES: FACES };
})(typeof window !== 'undefined' ? window : globalThis);
