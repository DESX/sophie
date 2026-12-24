// Browser checks of Sophie with the built-in test backend.
//
//   go build . && node e2e/run.mjs ./sophie
//
// Needs Node 18 or later and an installed Playwright (the playwright or
// playwright-core package, with its Chromium). Nothing is installed by this
// script. If the package is not found by Node, set PLAYWRIGHT to its folder;
// CHROMIUM may name the browser program.
//
// It starts the given Sophie on a free port with a temporary home folder and
// data file, runs the checks in order, stops it, and removes the folder unless
// KEEP=1. Screenshots go to the folder in SHOTS, if set. Exit code 1 if a
// check failed.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';

const require = createRequire(import.meta.url);
function playwright() {
  for (const name of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) {
    try { return require(name); } catch { /* next */ }
  }
  console.error('Playwright not found. Set PLAYWRIGHT to the folder of the playwright or playwright-core package.');
  process.exit(2);
}
const { chromium } = playwright();

const bin = resolve(process.argv[2] || './sophie');
if (!existsSync(bin)) { console.error(`no program at ${bin}; build it first: go build .`); process.exit(2); }
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { console.log(`The check script got ${sig}.`); process.exitCode = 1; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const home = mkdtempSync(join(tmpdir(), 'sophie-e2e-'));
const base = `http://127.0.0.1:${port}/`;

let server;
let login = ''; // the one-time login link Sophie prints
const token = () => readFileSync(join(home, 'e2e.trak.token'), 'utf8').split('\n')[1];
let stopping = false;
let restarting = false; // network errors are expected while the server is down on purpose
async function start() {
  stopping = false;
  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', join(home, 'e2e.trak')], {
    cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  server.stderr.on('data', (d) => { out += d; });
  server.on('exit', (code, signal) => { if (!stopping) console.log(`Sophie ended by itself: code ${code}, signal ${signal}\n${out.slice(-2000)}`); });
  for (let i = 0; i < 100; i++) {
    if (out.includes(base)) { login = out.match(/http:\/\/\S+\/_bittle\/login\?code=\S+/)?.[0] || ''; return; }
    if (server.exitCode !== null) break;
    await sleep(50);
  }
  throw new Error('Sophie did not start:\n' + out);
}
async function halt() {
  if (!server || server.exitCode !== null) return;
  stopping = true;
  const gone = new Promise((r) => server.once('exit', r));
  server.kill('SIGINT');
  await Promise.race([gone, sleep(3000)]);
  if (server.exitCode === null) server.kill('SIGKILL');
}

async function cmd(...args) {
  const r = await fetch(base + 'bittle/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bittle': '1', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ args }) });
  const j = await r.json();
  if (j.code !== 0) throw new Error(args.join(' ') + ': ' + j.out);
  return j.out.trim();
}

const results = [];
let page, browser;
async function check(name, f) {
  const t = performance.now();
  try {
    const note = await f();
    results.push(true);
    console.log(`PASS ${name} (${Math.round(performance.now() - t)} ms)${note ? ': ' + note : ''}`);
  } catch (err) {
    results.push(false);
    console.log(`FAIL ${name}: ${String(err.message || err).split('\n')[0]}`);
    if (shots) await page?.screenshot({ path: join(shots, 'fail-' + name.replace(/\W+/g, '-') + '.png') }).catch(() => {});
  }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const shot = (n) => shots && page.screenshot({ path: join(shots, n + '.png') });
const until = (f, arg, ms = 6000) => page.waitForFunction(f, arg, { timeout: ms });
const state = () => page.evaluate(() => document.querySelector('#status [data-col=state]')?.textContent);
const chat = () => page.evaluate(() => { const c = document.querySelector('#chat-panel bittle-chat'); return { total: c.total, rows: c.querySelectorAll('tbody tr').length }; });
const pick = (id) => page.evaluate((id) => { location.hash = id; }, id);
async function say(text) { await page.fill('#text', text); await page.press('#text', 'Enter'); }
async function connected() { await until(() => document.getElementById('link').textContent === 'Connected', null, 10000); }

try {
  await start();
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browser.on('disconnected', () => { if (!stopping) console.log('The browser went away.'); });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.slice(0, -1) });
  page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !(restarting && /net::ERR_/.test(m.text())) && !/api\/events/.test(m.location().url)) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  await check('page loads without console errors', async () => {
    await page.goto(login);
    await page.waitForURL(base, { timeout: 5000 }).catch(() => {});
    ok(page.url() === base, 'the login link led to ' + page.url());
    await connected();
    await sleep(300);
    await shot('01-first-run');
    ok(!errors.length, errors.join('; '));
  });

  let first;
  await check('first message starts a session and is answered', async () => {
    await say('hello');
    await until(() => document.querySelector('#chat-panel .b-result'));
    first = await page.evaluate(() => location.hash.slice(1));
    ok(/^s\d+$/.test(first), 'no session in the address: ' + first);
    await until(() => document.querySelector('#status [data-col=state]')?.textContent === 'idle');
  });

  const turns = Number(process.env.TURNS) || 1000;
  await check(`${turns} turns at full speed, page responsive`, async () => {
    await page.evaluate(() => {
      window.gaps = []; let last = performance.now();
      (function f() { const n = performance.now(); gaps.push(n - last); last = n; requestAnimationFrame(f); })();
    });
    const t = Date.now();
    const id = await cmd('session', 'start', '--name', 'thousand', '@repeat ' + turns);
    await pick(id);
    let most = 0;
    for (;;) {
      const c = await chat();
      most = Math.max(most, c.rows);
      if (c.total >= turns && await state() === 'idle' && await page.evaluate(() => document.querySelector('#status [data-col=detail]')?.textContent.startsWith('done'))) break;
      ok(Date.now() - t < 120000, `only ${c.total} turns after 120 s`);
      await sleep(100);
    }
    const g = await page.evaluate(() => { const s = gaps.slice().sort((a, b) => a - b); return [s[s.length >> 1], s[Math.floor(s.length * 0.95)], s.at(-1)].map(Math.round); });
    ok(most <= 200, `${most} rows in the page`);
    ok(g[1] < 200, `95% of frames within ${g[1]} ms`);
    await shot('02-thousand');
    return `${((Date.now() - t) / 1000).toFixed(1)} s; frames median/95%/worst ${g.join('/')} ms; at most ${most} rows in the page`;
  });

  await check('scrollbar jumps to the top and back to the bottom', async () => {
    const where = () => page.evaluate(() => {
      const c = document.querySelector('#chat-panel bittle-chat'); const s = c.querySelector('.b-scroller').getBoundingClientRect(); const tr = c.querySelector('.b-track').getBoundingClientRect();
      const on = [...c.querySelectorAll('tbody tr')].filter((r) => { const q = r.getBoundingClientRect(); return q.bottom > s.top && q.top < s.bottom; });
      return { first: Number(on[0]?.dataset.key.split('.')[1]), last: Number(on.at(-1)?.dataset.key.split('.')[1]), total: c.total, x: tr.x + tr.width / 2, top: tr.top, bottom: tr.bottom };
    });
    const w = await where();
    const times = [];
    for (const [y, want] of [[w.top + 1, (n) => n.first === 0], [w.bottom - 1, (n) => n.last === w.total - 1]]) {
      const t = performance.now();
      await page.mouse.click(w.x, y);
      let n;
      for (let i = 0; i < 100; i++) { n = await where(); if (want(n)) break; await sleep(10); }
      ok(want(n), `landed on ${n.first}..${n.last}`);
      times.push(Math.round(performance.now() - t));
      await sleep(200);
    }
    return `top ${times[0]} ms, bottom ${times[1]} ms`;
  });

  await check('live text and counters grow, closed and opened', async () => {
    const id = await cmd('session', 'start', '--name', 'paced', '--set', 'pace.reply=40', '--set', 'pace.bash=40');
    await pick(id);
    await say('<bash>\nfor i in 1 2 3 4 5 6; do echo "line $i of the slow output"; done\n</bash>');
    const last = () => page.evaluate(() => { const r = document.querySelector('#chat-panel tbody tr:last-child'); const q = (s) => r?.querySelector(s)?.textContent || ''; return { tail: q('.b-tail').length, received: q('.b-received'), output: q('.b-bash'), reply: q('.b-reply pre').length, out: q('.b-output pre').length }; });
    const grows = async (key, label) => { const a = (await last())[key]; await sleep(800); const b = (await last())[key]; ok(b > a || (typeof a === 'string' && a !== b), `${label} did not grow: ${a} then ${b}`); };
    await until(() => document.querySelector('#chat-panel .b-tail:not([hidden])'));
    await grows('tail', 'the closed row\'s text');
    await grows('received', 'the received counter');
    await page.click('#chat-panel tbody tr:last-child .b-arrow');
    await grows('reply', 'the opened reply');
    await until(() => document.querySelector('#chat-panel tbody tr:last-child .b-output pre')?.textContent.length > 0, null, 8000);
    await grows('out', 'the opened output');
    await shot('03-live-open');
    await page.click('#chat-panel tbody tr:last-child .b-arrow');
    await page.click('#chat-panel tbody tr:last-child .b-arrow');
    await grows('output', 'the output counter');
    await cmd('session', 'stop', id);
  });

  await check('watchdog rows are indented, Stop ends the run', async () => {
    const id = await cmd('session', 'start', '--name', 'watched', '--set', 'watchdog.w1=1');
    await pick(id);
    await say('@sleep 30\n@level 1');
    await until(() => document.querySelector('#chat-panel tr[data-kind=watchdog]'), null, 8000);
    const x = await page.evaluate(() => ['user', 'watchdog'].map((k) => document.querySelector(`#chat-panel tr[data-kind=${k}] .b-block`).getBoundingClientRect().left));
    ok(x[1] > x[0], `watchdog row at ${x[1]}, its turn at ${x[0]}`);
    await shot('04-watchdog');
    ok(!await page.evaluate(() => document.getElementById('stop').disabled), 'Stop is disabled while a script runs');
    const t = performance.now();
    await page.click('#stop');
    await until(() => document.querySelector('#status [data-col=state]')?.textContent === 'idle');
    await until(() => document.getElementById('stop').disabled);
    return `indented ${Math.round(x[1] - x[0])} px; idle ${Math.round(performance.now() - t)} ms after Stop, which is then disabled`;
  });

  await check('hide and unhide', async () => {
    await pick(first);
    const inTree = (yes) => until((yes) => document.querySelector('#tree').innerText.includes('hello') === yes, yes);
    await inTree(true);
    await page.click('#hide');
    await inTree(false);
    await until(() => document.getElementById('hide').textContent === 'Unhide session');
    await page.click('#hide');
    await inTree(true);
  });

  await check('time warp shows the past, read only, and returns', async () => {
    const id = await page.evaluate(() => [...document.querySelectorAll('#tree [data-id]')].find((e) => e.textContent.includes('thousand'))?.dataset.id) || await cmd('session', 'list').then((o) => o.split('\n').find((l) => l.includes('thousand')).split(/\s+/)[0]);
    await pick(id);
    await until((turns) => document.querySelector('#chat-panel bittle-chat').total >= turns, turns);
    const r = await page.locator('#warp input[type=range]').boundingBox();
    await page.mouse.click(r.x + r.width * 0.3, r.y + r.height / 2);
    await until((turns) => document.body.classList.contains('past') && document.querySelector('#chat-panel bittle-chat').total < turns, turns);
    ok(await page.evaluate(() => document.getElementById('send').disabled), 'Send is enabled in the past');
    await shot('05-past');
    await page.click('#warp button');
    await until((turns) => !document.body.classList.contains('past') && document.querySelector('#chat-panel bittle-chat').total >= turns, turns);
  });

  await check('a setting changed in the page applies at once', async () => {
    const id = await cmd('session', 'start', '--name', 'live setting', '--set', 'pace.reply=5');
    await pick(id);
    await say('<bash>\n# ' + 'x'.repeat(300) + '\necho hi\n</bash>');
    await sleep(1500);
    await page.click('#views button:nth-child(3)');
    const box = page.locator('#settings-panel input[id$="pace-reply"]');
    await box.fill('300');
    await page.locator('#settings-panel').getByRole('button', { name: 'Apply' }).click();
    const n = async () => parseInt(await page.innerText('#status [data-col=received]'));
    const a = await n(); await sleep(800); const b = await n();
    await page.click('#views button:nth-child(1)');
    ok(b - a > 100, `${a} B then ${b} B`);
    return `${a} B, then ${b} B 0.8 s later`;
  });

  await check('text selected while rows arrive stays, and copies', async () => {
    const id = await cmd('session', 'start', '--name', 'select', '--set', 'pace.bash=2000', '@repeat 300');
    await pick(id);
    await until(() => document.querySelector('#chat-panel bittle-chat').total > 20);
    const r = await page.evaluate(() => { const g = document.createRange(); g.selectNodeContents([...document.querySelectorAll('#chat-panel .b-summary')].at(-3)); const q = g.getBoundingClientRect(); return { x: q.left, y: q.top + q.height / 2, text: g.toString() }; });
    await page.mouse.move(r.x + 1, r.y); await page.mouse.down(); await page.mouse.move(r.x + 300, r.y, { steps: 6 }); await page.mouse.up();
    const sel = () => page.evaluate(() => getSelection().toString());
    const a = await sel(); await sleep(800); const b = await sel();
    await page.keyboard.press('Control+c');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    await page.evaluate(() => getSelection().removeAllRanges());
    await cmd('session', 'stop', id);
    ok(a === r.text && b === a && clip === a, JSON.stringify({ want: r.text, a, b, clip }));
  });

  await check('the page reconnects after a restart and keeps the draft', async () => {
    await pick(first);
    await page.fill('#text', 'a draft');
    restarting = true;
    await halt();
    await until(() => document.getElementById('link').textContent !== 'Connected');
    await start();
    const t = performance.now();
    await connected();
    await sleep(1500); // requests that failed while it was down are done
    restarting = false;
    ok(await page.inputValue('#text') === 'a draft', 'the draft is gone');
    await page.press('#text', 'Enter');
    await until((n) => document.querySelector('#chat-panel bittle-chat').total >= 2, null);
    return `${Math.round(performance.now() - t)} ms after it was back`;
  });

  await check('no console errors along the way', async () => ok(!errors.length, errors.join('; ')));
} catch (err) {
  console.log('FAIL setup: ' + (err.message || err));
  results.push(false);
} finally {
  stopping = true;
  await browser?.close();
  await halt();
  if (process.env.KEEP) console.log('kept: ' + home); else rmSync(home, { recursive: true, force: true });
}
const failed = results.filter((r) => !r).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
