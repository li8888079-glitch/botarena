// main.js — BotArena app wiring: screen tabs, live duel playback,
// replay stepping, league + comparison runs, log export/import.
// Screenshot presets (?shot=1..4) jump to the four briefed views with
// real duel state: live duel, replay step, leaderboard, version compare.
(function () {
  'use strict';
  var BA = window.BotArena;
  var bots = BA.bots, engine = BA.engine, league = BA.league;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    arena: { log: null, step: 0, playing: false, timer: null },
    replay: { log: null, step: 0 }
  };

  function fillBotSelect(el, selectedId) {
    el.innerHTML = bots.BOTS.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === selectedId ? ' selected' : '') + '>' +
        b.name + '</option>';
    }).join('');
  }
  function seedOf(el) {
    var n = parseInt(el.value, 10);
    return isNaN(n) ? 1 : Math.abs(n) % 1000000000;
  }
  function updatePill(log) {
    $('pill-seed').textContent = log.seed;
    $('pill-hash').textContent = '#' + log.hash;
  }

  /* ---------- tabs ---------- */
  function showScreen(name) {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.screen === name);
    });
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('active', s.id === 'screen-' + name);
    });
  }
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { showScreen(t.dataset.screen); });
  });

  /* ---------- arena ---------- */
  function renderArena() {
    var a = state.arena;
    BA.renderArena.renderStage($('arena-stage'), a.log, a.step);
    BA.renderArena.renderTimeline($('arena-timeline'), a.log, a.step, function (i) {
      stopPlayback(); a.step = i; renderArena();
    });
    $('step-slider').value = a.step;
    var r = engine.duelSteps(a.log)[a.step];
    $('step-label').textContent = 'Leg ' + r.leg + ' · Order ' + (r.index + 1) + '/30 · step ' + (a.step + 1) + '/60';
    updatePill(a.log);
    refreshExport();
  }
  function newArenaDuel(step) {
    stopPlayback();
    state.arena.log = engine.runDuel(seedOf($('arena-seed')), $('arena-bot-a').value, $('arena-bot-b').value);
    state.arena.step = step || 0;
    renderArena();
  }
  function stopPlayback() {
    state.arena.playing = false;
    if (state.arena.timer) clearInterval(state.arena.timer);
    state.arena.timer = null;
    $('play-toggle').textContent = '▶ Play';
  }
  function togglePlayback() {
    var a = state.arena;
    if (a.playing) { stopPlayback(); return; }
    if (a.step >= 59) a.step = 0;
    a.playing = true;
    $('play-toggle').textContent = '⏸ Pause';
    a.timer = setInterval(function () {
      if (a.step >= 59) { stopPlayback(); return; }
      a.step++; renderArena();
      if (a.step >= 59) stopPlayback();
    }, parseInt($('play-speed').value, 10));
  }
  $('arena-new').addEventListener('click', function () { newArenaDuel(0); });
  $('arena-dice').addEventListener('click', function () {
    $('arena-seed').value = Math.floor(Math.random() * 900000000) + 1000000;
    newArenaDuel(0);
  });
  ['arena-bot-a', 'arena-bot-b', 'arena-seed'].forEach(function (id) {
    $(id).addEventListener('change', function () { newArenaDuel(0); });
  });
  $('play-toggle').addEventListener('click', togglePlayback);
  $('play-speed').addEventListener('change', function () {
    if (state.arena.playing) { stopPlayback(); togglePlayback(); }
  });
  $('step-back').addEventListener('click', function () {
    stopPlayback(); state.arena.step = Math.max(0, state.arena.step - 1); renderArena();
  });
  $('step-forward').addEventListener('click', function () {
    stopPlayback(); state.arena.step = Math.min(59, state.arena.step + 1); renderArena();
  });
  $('step-slider').addEventListener('input', function (e) {
    stopPlayback(); state.arena.step = parseInt(e.target.value, 10); renderArena();
  });
  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if (e.key === ' ') { e.preventDefault(); togglePlayback(); }
    if (e.key === 'ArrowRight') $('step-forward').click();
    if (e.key === 'ArrowLeft') $('step-back').click();
  });

  /* ---------- replay ---------- */
  function renderReplay() {
    var rp = state.replay;
    BA.renderArena.renderStage($('replay-stage'), rp.log, rp.step);
    BA.renderScreens.renderWhy($('replay-why'), rp.log, rp.step);
    $('replay-slider').value = rp.step;
    var r = engine.duelSteps(rp.log)[rp.step];
    $('replay-step-label').textContent = 'Leg ' + r.leg + ' · Order ' + (r.index + 1) + '/30 · step ' + (rp.step + 1) + '/60';
    updatePill(rp.log);
  }
  function loadReplay(step) {
    state.replay.log = engine.runDuel(seedOf($('replay-seed')), $('replay-bot-a').value, $('replay-bot-b').value);
    state.replay.step = step || 0;
    renderReplay();
  }
  $('replay-load').addEventListener('click', function () { loadReplay(0); });
  $('replay-back').addEventListener('click', function () {
    state.replay.step = Math.max(0, state.replay.step - 1); renderReplay();
  });
  $('replay-forward').addEventListener('click', function () {
    state.replay.step = Math.min(59, state.replay.step + 1); renderReplay();
  });
  $('replay-slider').addEventListener('input', function (e) {
    state.replay.step = parseInt(e.target.value, 10); renderReplay();
  });

  $('arena-to-replay').addEventListener('click', function () {
    var log = state.arena.log;
    $('replay-bot-a').value = log.botA;
    $('replay-bot-b').value = log.botB;
    $('replay-seed').value = log.seed;
    loadReplay(state.arena.step);
    showScreen('replay');
  });
  // A changed order in Version comparison opens that exact order in Replay
  // (version Y vs the opponent, same seed, same leg and order).
  $('compare-changed').addEventListener('click', function (e) {
    var li = e.target.closest('.changed-order');
    if (!li) return;
    $('replay-bot-a').value = $('compare-y').value;
    $('replay-bot-b').value = li.dataset.opp;
    $('replay-seed').value = li.dataset.seed;
    loadReplay((parseInt(li.dataset.leg, 10) - 1) * 30 + parseInt(li.dataset.index, 10));
    showScreen('replay');
  });

  /* ---------- leaderboard ---------- */
  function runLeague() {
    var result = league.roundRobin(bots.LEAGUE_BOT_IDS, seedOf($('league-seed')),
      parseInt($('league-seeds').value, 10));
    BA.renderScreens.renderLeague($('league-podium'), $('league-table'), $('league-matrix'), result);
  }
  $('league-run').addEventListener('click', runLeague);

  /* ---------- version comparison ---------- */
  function runCompare() {
    var base = seedOf($('compare-seed'));
    var cmp = league.compareVersions($('compare-x').value, $('compare-y').value,
      [$('compare-opp-1').value, $('compare-opp-2').value, $('compare-opp-3').value],
      [base, base + 1, base + 2]);
    BA.renderScreens.renderCompare($('compare-hero'), $('compare-table'), $('compare-changed'), cmp);
  }
  $('compare-run').addEventListener('click', runCompare);

  /* ---------- developer export / import ---------- */
  /** Export the current duel as a full JSON log (seed, orders, bids, hash). */
  function exportDuelLog() { return JSON.stringify(state.arena.log, null, 1); }
  /** Import a duel log: rebuild it from seed + bots and verify its hash. */
  function importDuelLog(jsonText) {
    var log = JSON.parse(jsonText);
    if (log.format !== 'botarena-duel/1') throw new Error('not a botarena-duel/1 log');
    var rebuilt = engine.runDuel(log.seed, log.botA, log.botB);
    return { log: log, hashVerified: rebuilt.hash === log.hash, rebuiltHash: rebuilt.hash };
  }
  function refreshExport() {
    if (state.arena.log) $('log-json').value = exportDuelLog();
  }
  $('export-download').addEventListener('click', function () {
    var blob = new Blob([$('log-json').value], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'botarena-duel-seed' + state.arena.log.seed + '-' + state.arena.log.hash + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    $('dev-status').textContent = 'Downloaded ✓';
  });
  $('export-copy').addEventListener('click', function () {
    $('log-json').select();
    var done = function () { $('dev-status').textContent = 'Copied ✓'; };
    if (navigator.clipboard) navigator.clipboard.writeText($('log-json').value).then(done, done);
    else { document.execCommand('copy'); done(); }
  });
  $('import-load').addEventListener('click', function () {
    try {
      // Rebuild from seed + bots and verify the hash: a tampered or
      // stale log is caught here, because determinism is the product.
      var imported = importDuelLog($('log-json').value);
      var log = imported.log;
      $('replay-bot-a').value = log.botA;
      $('replay-bot-b').value = log.botB;
      $('replay-seed').value = log.seed;
      loadReplay(0);
      showScreen('replay');
      $('dev-status').textContent = imported.hashVerified
        ? 'Imported ✓ hash verified #' + log.hash
        : 'Imported, but hash mismatch: log #' + log.hash + ' vs rebuilt #' + imported.rebuiltHash;
    } catch (err) {
      $('dev-status').textContent = 'Import failed: ' + err.message;
    }
  });

  /* ---------- init + screenshot presets ---------- */
  fillBotSelect($('arena-bot-a'), 'taktik-v2');
  fillBotSelect($('arena-bot-b'), 'sniper');
  fillBotSelect($('replay-bot-a'), 'taktik-v2');
  fillBotSelect($('replay-bot-b'), 'sniper');
  fillBotSelect($('compare-x'), 'taktik-v1');
  fillBotSelect($('compare-y'), 'taktik-v2');
  fillBotSelect($('compare-opp-1'), 'sprint');
  fillBotSelect($('compare-opp-2'), 'marge');
  fillBotSelect($('compare-opp-3'), 'zufall');

  var params = new URLSearchParams(location.search);
  var shot = params.get('shot');
  if (params.get('seed')) { $('arena-seed').value = params.get('seed'); $('replay-seed').value = params.get('seed'); }
  if (params.get('a')) { $('arena-bot-a').value = params.get('a'); $('replay-bot-a').value = params.get('a'); }
  if (params.get('b')) { $('arena-bot-b').value = params.get('b'); $('replay-bot-b').value = params.get('b'); }

  newArenaDuel(13);            // open mid-duel: the arena is alive at once
  loadReplay(32);
  runLeague();
  runCompare();

  if (shot === '1') { showScreen('arena'); state.arena.step = 13; renderArena(); }
  else if (shot === '2') { showScreen('replay'); state.replay.step = 32; renderReplay(); }
  else if (shot === '3') { showScreen('leaderboard'); }
  else if (shot === '4') { showScreen('compare'); }
  else if (params.get('screen')) showScreen(params.get('screen'));
  if (params.get('step')) {
    state.arena.step = Math.max(0, Math.min(59, parseInt(params.get('step'), 10) || 0));
    renderArena();
  }
})();
