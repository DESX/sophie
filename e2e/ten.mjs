// The long-chat check of docs/FOUNDATION.md, item 2: a chat of 10,000 turns
// opens, scrolls back and jumps anywhere with no visible delay.
//
//   go build . && node e2e/ten.mjs ./sophie
//
// The first run makes the 10,000 turns with the test backend (about a minute)
// and keeps the data file in CACHE (default: sophie-ten.trak in the system's
// temporary folder); later runs copy it and take a few seconds. TURNS changes
// the length. PLAYWRIGHT and CHROMIUM as in run.mjs. Exit code 1 on a miss.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync, copyFileSync, renameSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const n of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(n); } catch { /* next */ } }
  console.error('Playwright not found. Set PLAYWRIGHT to the folder of the playwright or playwright-core package.'); process.exit(2);
})();
const bin = resolve(process.argv[2] || './sophie');
if (!existsSync(bin)) { console.error(`no program at ${bin}; build it first: go build .`); process.exit(2); }
const turns = Number(process.env.TURNS) || 10000;
const cache = process.env.CACHE || join(tmpdir(), `sophie-ten-${turns}.trak`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const home = mkdtempSync(join(tmpdir(), 'sophie-ten-'));
const data = join(home, 'ten.trak');
const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const base = `http://127.0.0.1:${port}/`;

let server, stopping = false, login = '';
const token = () => readFileSync(data + '.token', 'utf8').split('\n')[1];
async function start() {
  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', data], { cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  server.stderr.on('data', (d) => { out += d; });
  server.on('exit', (code, sig) => { if (!stopping) console.log(`Sophie ended by itself: code ${code}, signal ${sig}\n${out.slice(-1000)}`); });
  const t = Date.now();
  while (!(login = out.match(/http:\/\/\S+\/_bittle\/login\?code=\S+/)?.[0])) { if (server.exitCode !== null || Date.now() - t > 10000) throw new Error('Sophie did not start:\n' + out); await sleep(20); }
  return Date.now() - t;
}
async function halt() {
  if (!server || server.exitCode !== null) return;
  stopping = true;
  const gone = new Promise((r) => server.once('exit', r));
  server.kill('SIGINT');
  await Promise.race([gone, sleep(3000)]);
  if (server.exitCode === null) server.kill('SIGKILL');
  stopping = false;
}
async function cmd(...args) {
  const r = await fetch(base + 'bittle/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bittle': '1', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ args }) });
  const j = await r.json();
  if (j.code !== 0) throw new Error(args.join(' ') + ': ' + j.out);
  return j.out.trim();
}

const misses = [];
const want = (cond, msg) => { if (!cond) misses.push(msg); };
let browser;
try {
  if (!existsSync(cache)) {
    console.log(`Making ${turns} turns once, into ${cache} ...`);
    const t = Date.now();
    await start();
    const id = await cmd('session', 'start', '--name', 'ten thousand', '@repeat ' + turns);
    for (;;) {
      const l = await cmd('session', 'list');
      if (new RegExp(`^${id}\\s.*\\bidle\\b`, 'm').test(l) && Date.now() - t > 2000) break;
      if (Date.now() - t > 600000) throw new Error('not done after 10 minutes');
      await sleep(1000);
    }
    await halt();
    copyFileSync(data, cache + '.part'); renameSync(cache + '.part', cache);
    console.log(`made in ${((Date.now() - t) / 1000).toFixed(0)} s`);
  } else copyFileSync(cache, data);

  const up = await start();
  const id = (await cmd('session', 'list')).match(/^(s\d+)\s.*ten thousand/m)?.[1];
  if (!id) throw new Error('no ten thousand session in ' + cache);
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const view = () => page.evaluate(() => {
    const c = document.querySelector('#chat-panel bittle-chat'); const s = c?.querySelector('.b-scroller')?.getBoundingClientRect();
    const on = s ? [...c.querySelectorAll('tbody tr')].filter((r) => { const q = r.getBoundingClientRect(); return q.bottom > s.top && q.top < s.bottom && r.dataset.key; }) : [];
    const n = (r) => Number(r?.dataset.key.split('.')[1]);
    return { total: c?.total ?? 0, rows: c?.querySelectorAll('tbody tr').length ?? 0, first: n(on[0]), last: n(on.at(-1)) };
  });
  const frames = () => page.evaluate(() => { window.gaps = []; window.most = 0; let l = performance.now(); (function f() { const n = performance.now(); gaps.push(n - l); l = n; most = Math.max(most, document.querySelectorAll('#chat-panel bittle-chat tbody tr').length); window.raf = requestAnimationFrame(f); })(); });
  const gaps = () => page.evaluate(() => { cancelAnimationFrame(window.raf); const s = gaps.slice(1).sort((a, b) => a - b); return { rows: most, median: Math.round(s[s.length >> 1]), p99: Math.round(s[Math.floor(s.length * 0.99)]), worst: Math.round(s.at(-1)) }; });

  await page.goto(login); // sets the cookie, then goes on to /
  await page.waitForURL(base, { timeout: 5000 });
  // open
  let t = performance.now();
  await page.goto(base + '#' + id);
  let v;
  for (;;) { v = await view(); if (v.total >= turns && v.last === v.total - 1) break; if (performance.now() - t > 10000) break; await sleep(10); }
  const open = Math.round(performance.now() - t);
  want(open < 1000, `open took ${open} ms`);
  want(v.total >= turns && v.last === v.total - 1, `open shows ${v.first}..${v.last} of ${v.total}`);
  let most = v.rows;

  // scroll back by wheel, then by dragging the thumb from the end to the start
  await page.hover('#chat-panel .b-scroller');
  await frames();
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, -1500); await sleep(16); }
  const wheel = await gaps();
  const tr = await page.evaluate(() => { const r = document.querySelector('#chat-panel .b-track').getBoundingClientRect(); return { x: r.x + r.width / 2, top: r.top, bottom: r.bottom }; });
  await page.mouse.click(tr.x, tr.bottom - 1); await sleep(200);
  const th = await page.evaluate(() => { const r = document.querySelector('#chat-panel .b-thumb')?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await frames();
  if (th) {
    await page.mouse.move(th.x, th.y); await page.mouse.down();
    for (let i = 1; i <= 60; i++) { await page.mouse.move(th.x, th.y - (th.y - tr.top) * i / 60); await sleep(16); }
    await page.mouse.up();
  } else misses.push('no scrollbar thumb');
  const drag = await gaps();
  most = Math.max(most, wheel.rows, drag.rows);
  v = await view();
  want(v.first < v.total * 0.02, `dragging to the top shows ${v.first}..${v.last}`);
  for (const g of [wheel, drag]) want(g.median < 20 && g.p99 < 50, `frames median ${g.median} ms, 99% within ${g.p99} ms`);

  // jump anywhere
  const jumps = [];
  const since = await page.evaluate(() => performance.now());
  for (const f of [0.5, 0.1, 0.9, 0.33, 0.66, 0.02, 0.98, 0.25]) {
    const y = tr.top + (tr.bottom - tr.top) * f;
    // timed in the page: from the press on the track to the first frame that shows the place
    await page.evaluate((f) => { window.jumped = new Promise((done) => {
      setTimeout(() => done({ ms: 9999 }), 3000);
      const c = document.querySelector('#chat-panel bittle-chat'); const s = c.querySelector('.b-scroller');
      c.querySelector('.b-track').addEventListener('pointerdown', () => {
        const t0 = performance.now();
        (function look() {
          const b = s.getBoundingClientRect();
          const on = [...c.querySelectorAll('tbody tr')].filter((r) => { const q = r.getBoundingClientRect(); return q.bottom > b.top && q.top < b.bottom && r.dataset.key; }).map((r) => Number(r.dataset.key.split('.')[1]));
          if (on.length && Math.abs((on[0] + on.at(-1)) / 2 - f * c.total) < c.total * 0.03) return done({ ms: Math.round(performance.now() - t0), first: on[0], last: on.at(-1) });
          if (performance.now() - t0 > 2000) return done({ ms: 9999, first: on[0], last: on.at(-1) });
          requestAnimationFrame(look);
        })();
      }, { once: true, capture: true });
    }); }, f);
    await page.mouse.click(tr.x, y);
    const r = await page.evaluate(() => window.jumped); v = { ...await view(), first: r.first, last: r.last };
    const ms = r.ms;
    jumps.push(ms);
    want(ms < 100, `jump to ${Math.round(f * 100)}% took ${ms} ms, shows ${v.first}..${v.last}`);
    most = Math.max(most, v.rows);
  }
  const asks = await page.evaluate((t) => performance.getEntriesByType('resource').filter((e) => e.startTime > t && /\/api\//.test(e.name)).map((e) => Math.round(e.duration)).sort((a, b) => a - b), since);
  want(most <= 300, `${most} rows in the page`);
  console.log(`${turns} turns: Sophie up in ${up} ms; open ${open} ms; frames median/99%/worst: wheel ${wheel.median}/${wheel.p99}/${wheel.worst} ms, thumb drag ${drag.median}/${drag.p99}/${drag.worst} ms; jumps ${jumps.join(' ')} ms (${asks.length} reads from Sophie, median ${asks[asks.length >> 1]} ms, slowest ${asks.at(-1)} ms); at most ${most} rows in the page`);
} catch (err) {
  misses.push(String(err.message || err));
} finally {
  await browser?.close();
  await halt();
  rmSync(home, { recursive: true, force: true });
}
for (const m of misses) console.log('MISS ' + m);
console.log(misses.length ? 'FAIL' : 'PASS');
process.exitCode = misses.length ? 1 : 0;
