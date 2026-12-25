// The long-chat check of docs/FOUNDATION.md, point 2: a chat of 10,000 turns
// opens, scrolls back and jumps anywhere with no visible delay, on Bittle's
// chat widget in Sophie's page.
//
//   go build . && node e2e/ten.mjs ./sophie
//
// It makes the session with e2e/gen (go run, about 2 s) in a temporary
// folder, starts Sophie on it and measures in the page: open (from the
// navigation to the newest rows on screen), the frames while scrolling back
// by wheel and while dragging from the end to the start, and jumps to 8
// points by the scrollbar and to 4 by the turn box. TURNS changes the
// length. PLAYWRIGHT and CHROMIUM as in run.mjs. Exit code 1 on a miss.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir, loadavg, cpus } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const n of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(n); } catch { /* next */ } }
  console.error('Playwright not found. Set PLAYWRIGHT to the folder of the playwright or playwright-core package.'); process.exit(2);
})();
const bin = resolve(process.argv[2] || './sophie');
if (!existsSync(bin)) { console.error(`no program at ${bin}; build it first: go build .`); process.exit(2); }
const turns = Number(process.env.TURNS) || 10000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const home = mkdtempSync(join(tmpdir(), 'sophie-ten-'));
const data = join(home, 'ten.trak');
const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const base = `http://127.0.0.1:${port}/`;
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]); };

// In the page: shown() waits until the rows on the chat's screen are all
// there, and gives the time; frames record animation frames.
function helpers() {
  const onScreen = () => {
    const chat = document.getElementById('chat');
    const box = chat?.querySelector('.b-scroller')?.getBoundingClientRect();
    if (!box) return [];
    return [...chat.querySelectorAll('.b-win > article')].filter((r) => {
      const b = r.getBoundingClientRect();
      return b.bottom > box.top + 2 && b.top < box.bottom - 2;
    });
  };
  window.__onScreen = () => onScreen().map((r) => r.textContent);
  // It gives up after 15 s, saying what is on screen, so a check never hangs.
  window.__shown = (also = () => true) => new Promise((resolve, reject) => {
    const t0 = performance.now();
    const look = () => {
      const rows = onScreen();
      if (rows.length && !rows.some((r) => r.classList.contains('b-wait')) && also(rows)) resolve(performance.now());
      else if (performance.now() - t0 > 15000) {
        const s = document.querySelector('#chat .b-scroller');
        reject(new Error(`rows not shown in 15 s: ${rows.length} on screen, ${rows.filter((r) => r.classList.contains('b-wait')).length} waiting, ` +
          `scrollTop ${Math.round(s?.scrollTop)} of ${s?.scrollHeight}, first ${JSON.stringify(rows[0]?.textContent.slice(0, 80) ?? null)}`));
      } else requestAnimationFrame(look);
    };
    look();
  });
  window.__frames = { on: false, times: [] };
  const tick = (t) => { if (window.__frames.on) window.__frames.times.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

let server, stopping = false;
const misses = [];
const want = (cond, msg) => { if (!cond) misses.push(msg); };
let browser, step = 'start';
try {
  const made = Date.now();
  execFileSync('go', ['run', './e2e/gen', '-data', data, '-turns', String(turns)], { cwd: resolve(dirname(fileURLToPath(import.meta.url)), '..'), stdio: 'inherit' });
  const gen = Date.now() - made;

  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', data], { cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', login;
  server.stdout.on('data', (d) => { out += d; });
  server.stderr.on('data', (d) => { out += d; });
  server.on('exit', (code, sig) => { if (!stopping) console.log(`Sophie ended by itself: code ${code}, signal ${sig}\n${out.slice(-1000)}`); });
  const t0 = Date.now();
  while (!(login = out.match(/http:\/\/\S+\/_bittle\/login\?code=\w+/)?.[0])) { if (server.exitCode !== null || Date.now() - t0 > 10000) throw new Error('Sophie did not start:\n' + out); await sleep(20); }
  const up = Date.now() - t0;

  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addInitScript(helpers);
  const page = await context.newPage();
  await page.goto(login);
  await page.waitForURL(base, { timeout: 5000 });
  const count = () => page.$$eval('#chat .b-win > article', (r) => r.length);

  step = 'open';
  // open: from the navigation's start to the newest rows on screen
  await page.goto(base + '#1');
  const open = Math.round(await page.evaluate((n) => window.__shown((rows) => rows.some((r) => r.textContent.includes(`All ${n} steps are done.`))), turns));
  want(open < 1000, `open took ${open} ms`);
  let most = await count();

  step = 'wheel';
  // scroll back by wheel
  const box = await page.$eval('#chat .b-scroller', (s) => { const b = s.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await page.mouse.move(box.x, box.y);
  const record = () => page.evaluate(() => { window.__frames.times = []; window.__frames.on = true; });
  const gaps = async () => {
    const t = await page.evaluate(() => { window.__frames.on = false; return window.__frames.times; });
    const g = t.slice(1).map((x, i) => x - t[i]);
    return { n: g.length, median: quantile(g, 0.5), p99: quantile(g, 0.99), worst: Math.round(Math.max(...g)) };
  };
  await record();
  for (let k = 0; k < 240; k++) {
    await page.mouse.wheel(0, -120);
    await sleep(12);
    if (k % 40 === 0) most = Math.max(most, await count());
  }
  await sleep(200);
  const wheel = await gaps();

  step = 'drag';
  // drag from the end to the start, as a thumb dragged over 2 s: one step a frame
  await page.click('#chat .b-latest');
  await page.evaluate(() => window.__shown());
  await record();
  await page.evaluate(() => new Promise((done) => {
    const s = document.querySelector('#chat .b-scroller');
    const from = s.scrollHeight - s.clientHeight;
    let i = 0;
    (function step() { s.scrollTop = from * (1 - ++i / 120); if (i < 120) requestAnimationFrame(step); else done(); })();
  }));
  await page.evaluate(() => window.__shown());
  const drag = await gaps();
  most = Math.max(most, await count());
  // The thumb stays at the top: heights measured on the way may move the
  // rows under it, so the top is asked for once more, as the held thumb does.
  const top = await page.evaluate(() => {
    document.querySelector('#chat .b-scroller').scrollTop = 0;
    return Promise.race([window.__shown((rows) => rows.some((r) => r.textContent.includes('Message 1 of the user'))), new Promise((r) => setTimeout(() => r(0), 1000))]);
  });
  want(top > 0, 'dragging to the start does not show the first turn');
  for (const [what, g] of [['wheel', wheel], ['drag', drag]]) want(g.median < 20 && g.p99 < 50, `${what}: frames median ${g.median} ms, 99% within ${g.p99} ms`);

  step = 'jumps by the scrollbar';
  // jump anywhere by the scrollbar: from setting the place to its rows on screen
  const jumps = [];
  for (const f of [0.5, 0.1, 0.9, 0.33, 0.66, 0.02, 0.98, 0.25]) {
    const ms = Math.round(await page.evaluate(async (f) => {
      const s = document.querySelector('#chat .b-scroller');
      const t = performance.now();
      s.scrollTop = (s.scrollHeight - s.clientHeight) * f;
      return (await window.__shown()) - t;
    }, f));
    jumps.push(ms);
    want(ms < 100, `a jump to ${Math.round(f * 100)}% took ${ms} ms`);
    most = Math.max(most, await count());
  }
  step = 'jumps by the turn box';
  // and by the turn box
  const finds = [];
  for (const turn of [1234, 8765, 42, 5000].filter((t) => t < turns)) {
    await page.fill('#chat .b-find input', String(turn));
    const ms = Math.round(await page.evaluate((turn) => {
      let t0 = 0;
      document.querySelector('#chat .b-find').addEventListener('submit', () => { t0 = performance.now(); }, { once: true, capture: true });
      document.querySelector('#chat .b-find button').click();
      return window.__shown((rows) => rows.some((r) => r.classList.contains('b-hit') && r.textContent.includes(`turn ${turn.toLocaleString('en-US')}`))).then((t) => t - t0);
    }, turn));
    finds.push(ms);
    want(ms < 100, `a jump to turn ${turn} took ${ms} ms`);
  }
  most = Math.max(most, await count());
  want(most <= 300, `${most} rows in the page`);
  console.log(`load ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cpus`);
  console.log(`${turns} turns: made in ${gen} ms (go run included), Sophie up in ${up} ms; open ${open} ms;`);
  console.log(`  frames median/99%/worst: wheel ${wheel.median}/${wheel.p99}/${wheel.worst} ms (${wheel.n} frames), drag ${drag.median}/${drag.p99}/${drag.worst} ms (${drag.n} frames);`);
  console.log(`  jumps by the scrollbar ${jumps.join(' ')} ms, by the turn box ${finds.join(' ')} ms; at most ${most} rows in the page`);
} catch (err) {
  misses.push(`${step}: ${String(err.message || err).split('\n')[0]}`);
} finally {
  stopping = true;
  await browser?.close();
  if (server && server.exitCode === null) {
    const gone = new Promise((r) => server.once('exit', r));
    server.kill('SIGINT');
    await Promise.race([gone, sleep(3000)]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
  rmSync(home, { recursive: true, force: true });
}
for (const m of misses) console.log('MISS ' + m);
console.log(misses.length ? 'FAIL' : 'PASS');
process.exitCode = misses.length ? 1 : 0;
