// shots.mjs — captures the 4 briefed screenshots from the real app.
// Uses the ?shot=1..4 presets in game/src/main.js (live duel, replay step,
// leaderboard, version comparison), each a real duel state, at 1280x860.
// Requires playwright-core + a Chromium:  npm i playwright-core
//                                          npx playwright-core install --only-shell chromium
// Usage: node tools/shots.mjs
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { ({ chromium } = await import('/tmp/botarena-shots/node_modules/playwright-core/lib/server/registry/index.js').catch(() => ({}))); }
if (!chromium) {
  const { createRequire } = await import('node:module');
  chromium = createRequire('/tmp/botarena-shots/')('playwright-core').chromium;
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const names = ['1-live-duel.jpg', '2-replay.jpg', '3-leaderboard.jpg', '4-version-compare.jpg'];
mkdirSync(join(root, 'screenshots'), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
for (let i = 1; i <= 4; i++) {
  const url = pathToFileURL(join(root, 'game', 'index.html'));
  url.search = '?shot=' + i;
  await page.goto(url.href);
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(root, 'screenshots', names[i - 1]), type: 'jpeg', quality: 84 });
  console.log('wrote screenshots/' + names[i - 1]);
}
await browser.close();
