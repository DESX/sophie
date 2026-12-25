// Browser checks of Sophie, against a fake model that this script serves.
//
//   go build . && node e2e/run.mjs ./sophie
//
// Needs Node 18 or later and an installed Playwright (the playwright or
// playwright-core package, with its Chromium). Nothing is installed by this
// script. If Node does not find the package, set PLAYWRIGHT to its folder;
// CHROMIUM may name the browser program.
//
// It serves an OpenAI-style chat-completions endpoint on a free loopback port,
// whose replies follow messaging's rule (each opens with the start call),
// starts the given Sophie with a temporary home folder and data file, and adds
// a connection to that endpoint through Bittle's connections API.
// It runs the checks in order, stops Sophie and removes the folder unless
// KEEP=1. Screenshots go to the folder in SHOTS, if set. Exit code 1 if a
// check failed.
import { spawn, execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import http from 'node:http';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const n of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(n); } catch { /* next */ } }
  console.error('Playwright not found. Set PLAYWRIGHT to the folder of the playwright or playwright-core package.'); process.exit(2);
})();
const bin = resolve(process.argv[2] || './sophie');
if (!existsSync(bin)) { console.error(`no program at ${bin}; build it first: go build .`); process.exit(2); }
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { console.log(`The check script got ${sig}.`); process.exitCode = 1; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const free = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const home = mkdtempSync(join(tmpdir(), 'sophie-e2e-'));
const data = join(home, 'e2e.trak');
const port = await free();
const base = `http://127.0.0.1:${port}/`;

// The fake model. It reads the newest message and answers with a program
// that talks: messages with "slow", "fail" or "recall" get a long job, a
// reply without the start call (refused, then answered), and a look at the
// conversation through the history command.
const asked = [];
const quick = 'sophie start 1 "Working on it"\nfor i in 1 2 3; do echo "step $i"; done\nsophie chat "Half way there"\nsophie done "Finished: 3 steps"';
function reply(messages) {
  const last = messages.at(-1)?.content || '';
  if (/Watchdog turn/.test(last)) return 'sophie ok';
  if (/The context is full/.test(last)) return 'Nothing to keep.';
  if (/start call/.test(last)) return 'sophie done "Sorry, that one went wrong."';
  const user = last.split('\n').filter((l) => l.startsWith('user:')).join('\n');
  if (/slow/.test(user)) return 'sophie start 2 "A long job"\nfor i in $(seq 60); do echo "tick $i"; sleep 1; done\nsophie done "The long job is over"';
  if (/fail/.test(user)) return 'echo no start call';
  if (/recall/.test(user)) return 'sophie start 1 "Looking back"\nsophie chat "You said: $(sophie history user --grep marmalade | head -1 | cut -d" " -f4-)"\nsophie done "That was all"';
  if (user) return quick;
  return 'sophie done';
}
const model = http.createServer((q, r) => {
  let body = '';
  q.on('data', (d) => { body += d; });
  q.on('end', () => {
    const b = JSON.parse(body);
    asked.push(b);
    r.writeHead(200, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply(b.messages) }, finish_reason: 'stop' }], usage: { total_tokens: 1000 } }));
  });
});
const modelPort = await free();
await new Promise((r) => model.listen(modelPort, '127.0.0.1', r));

let server, login = '', stopping = false;
const token = () => readFileSync(data + '.token', 'utf8').split('\n')[1];
async function start() {
  stopping = false;
  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', data], {
    cwd: home, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  server.stdout.on('data', (d) => { out += d; });
  server.stderr.on('data', (d) => { out += d; });
  server.on('exit', (code, signal) => { if (!stopping) console.log(`Sophie ended by itself: code ${code}, signal ${signal}\n${out.slice(-2000)}`); });
  for (let i = 0; i < 200; i++) {
    if ((login = out.match(/http:\/\/\S+\/_bittle\/login\?code=\w+/)?.[0])) return;
    if (server.exitCode !== null) break;
    await sleep(25);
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
// Sophie's command line, a client of the running Sophie through Bittle's cli.
const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') };
const cmd = (...args) => new Promise((r) => execFile(bin, ['-data', data, ...args], { env, timeout: 10000 }, (err, stdout, stderr) => r({ code: err ? err.code : 0, stdout, stderr })));
const api = (path, init = {}) => fetch(base + 'api/' + path, { ...init, headers: { Authorization: 'Bearer ' + token(), 'X-Bittle': '1', 'Content-Type': 'application/json', ...init.headers } });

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
const until = (f, arg, ms = 8000) => page.waitForFunction(f, arg, { timeout: ms });
const chatHas = (text, ms) => until((t) => [...document.querySelectorAll('#chat article')].some((a) => a.textContent.includes(t)), text, ms);
async function say(text) { await page.fill('#compose textarea', text); await page.press('#compose textarea', 'Enter'); }

try {
  await start();
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  browser.on('disconnected', () => { if (!stopping) console.log('The browser went away.'); });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  let expected = false; // console errors that a check causes on purpose
  page.on('console', (m) => { if (m.type() === 'error' && !expected) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  await check('a model connection is added through the API', async () => {
    const r = await api('connections', { method: 'POST', body: JSON.stringify({ name: 'main', url: `http://127.0.0.1:${modelPort}/v1`, model: 'fake', method: 'none' }) });
    ok(r.status === 201, `${r.status} ${await r.text()}`);
  });

  await check('the printed login link opens the page', async () => {
    await page.goto(login);
    await page.waitForURL(base, { timeout: 5000 });
    await until(() => document.getElementById('link').textContent === 'Connected', null, 10000);
    await shot('01-first');
  });

  await check('the tunnels widget is shown, with its open form', async () => {
    await page.locator('#tunnels .b-open').waitFor({ state: 'visible' });
    ok(await page.locator('#tunnels-panel').isVisible(), 'the tunnels panel is hidden');
  });

  let n = 0;
  await check('a new session starts and is picked', async () => {
    await page.click('button[aria-controls=new]');
    await page.fill('#new-form input', 'first');
    await page.click('#new-form .b-start');
    await page.waitForURL(/#\d+$/);
    n = Number(new URL(page.url()).hash.slice(1));
    await until((n) => document.querySelector('#sessions [aria-selected=true]')?.textContent.includes('first'), n);
    await until(() => document.querySelector('#status .b-name')?.textContent === 'first');
    return `session ${n}`;
  });

  await check('a message gets the agent\'s messages, live', async () => {
    const t = performance.now();
    await say('hello, my word is marmalade');
    await chatHas('hello, my word is marmalade');
    await chatHas('Finished: 3 steps');
    const ms = Math.round(performance.now() - t);
    for (const text of ['Working on it', 'Half way there']) await chatHas(text);
    ok(await page.inputValue('#compose textarea') === '', 'the box was not emptied');
    await shot('02-answered');
    return `the last message ${ms} ms after Enter`;
  });

  await check('the model was asked with messaging and history switched on', async () => {
    const sys = asked[0]?.messages?.[0]?.content || '';
    ok(asked[0]?.model === 'fake', 'model ' + asked[0]?.model);
    ok(sys.includes('sophie start LEVEL') && sys.includes('sophie history KIND'), 'the system prompt lacks the start call or history');
    ok(sys.includes('`sophie tunnel open') && !sys.includes('bittle tunnel'), 'the system prompt lacks sophie tunnel, or names bittle tunnel');
  });

  await check('a reply without the start call is refused, and the model is told why', async () => {
    await say('please fail');
    await chatHas('Sorry, that one went wrong.');
    ok(asked.some((b) => /start call/.test(b.messages.at(-1).content)), 'no prompt told the model why');
  });

  await check('the agent reads the conversation as plain text', async () => {
    await say('recall what I said');
    await chatHas('You said: hello, my word is marmalade');
  });

  await check('a script reads the conversation with the bearer token', async () => {
    const r = await fetch(base + `api/history?session=${n}&lists=inbox`, { headers: { Authorization: 'Bearer ' + token() } });
    const p = await r.json();
    ok(p.rows.map((x) => x.cells.text).join('|') === 'hello, my word is marmalade|please fail|recall what I said', JSON.stringify(p.rows.map((x) => x.cells.text)));
    const none = await fetch(base + `api/history?session=${n}`);
    ok(none.status === 401, `without the token: ${none.status}`);
  });

  await check('sophie list and sophie show, with the bearer from the token file', async () => {
    const list = await cmd('list');
    ok(list.code === 0 && new RegExp(`^${n}\\s.*first`, 'm').test(list.stdout), `list: ${list.code} ${list.stdout} ${list.stderr}`);
    const show = await cmd('show', String(n), '--kind', 'user', '--grep', 'marmalade');
    ok(show.code === 0 && show.stdout.includes('hello, my word is marmalade'), `show: ${show.code} ${show.stdout} ${show.stderr}`);
    const none = await cmd('show', String(n), '--kind', 'user', '--grep', 'no such words');
    ok(none.code === 1, `show of nothing: exit code ${none.code}`);
  });

  await check('sophie link prints a link that logs in', async () => {
    const r = await cmd('link');
    const link = r.stdout.match(/http:\/\/\S+\/_bittle\/login\?code=\w+/)?.[0];
    ok(r.code === 0 && link, `link: ${r.code} ${r.stdout} ${r.stderr}`);
    const fresh = await browser.newContext();
    try {
      const p = await fresh.newPage();
      await p.goto(link);
      await p.waitForURL(base, { timeout: 5000 });
      await p.waitForFunction(() => document.getElementById('link').textContent === 'Connected', null, { timeout: 10000 });
    } finally { await fresh.close(); }
  });

  await check('Stop ends a long job', async () => {
    await say('something slow');
    await chatHas('A long job');
    await page.locator('#compose .b-stop').waitFor({ state: 'visible' });
    await page.click('#compose .b-stop');
    await page.locator('#status .b-what', { hasText: 'idle' }).waitFor({ timeout: 15000 });
    await until(() => document.querySelector('#sessions [aria-selected=true]')?.textContent.includes('idle'), null, 3000);
  });

  await check('the connection is ready in the settings, with the defaults and globals', async () => {
    await page.click('button[aria-controls=settings]');
    await until(() => document.querySelector('#settings bittle-connections')?.textContent.includes('fake'));
    await until(() => document.querySelector('#settings bittle-settings[scope=defaults]')?.textContent.includes('Approval mode'));
    const c = await (await api('connections/main')).json();
    ok(c.state === 'ready' && c.method === 'none', JSON.stringify(c));
    ok(await page.$eval('#settings .b-setting', (e) => getComputedStyle(e).display) === 'grid', 'settings.css not applied');
    await shot('03-settings');
    await page.click('button[aria-controls=settings]');
  });

  await check('in approval mode a program waits, a bad edit is refused, and it runs once approved', async () => {
    const r = await api('settings/set', { method: 'POST', body: JSON.stringify({ scope: 'session', session: n, name: 'approve', value: 'true' }) });
    ok(r.ok, await r.text());
    await say('please approve this');
    await page.locator('#approve .b-head', { hasText: 'waits for your approval' }).waitFor();
    await shot('04-approval');
    // An edit is checked with the session's bash: a syntax error is refused, and the job still waits.
    const { pending } = await (await api(`approve/?session=${n}`)).json();
    const bad = await api(`approve/decide?session=${n}`, { method: 'POST', body: JSON.stringify({ prompt: pending.prompt, decision: 'edit', text: 'if then' }) });
    ok(bad.status === 422 && pending.checked, `an edit with a syntax error: ${bad.status} ${await bad.text()}, checked ${pending.checked}`);
    await page.locator('#approve button', { hasText: 'Approve' }).click();
    await chatHas('please approve this');
    // The record, not the chat, whose rows are virtualised: the job's own message.
    for (let i = 0; ; i++) {
      const rows = (await (await api(`history?session=${n}&lists=agent&offset=-1`)).json()).rows;
      if (rows[0]?.cells.text === 'Finished: 3 steps') break;
      ok(i < 80, 'the approved job sent no message: ' + JSON.stringify(rows));
      await sleep(100);
    }
    await chatHas('Finished: 3 steps');
    // Nothing waits; the decision is kept, folded, in the widget.
    await page.locator('#approve .b-job').waitFor({ state: 'hidden' });
    await page.locator('#approve .b-past summary', { hasText: 'Past decisions (1)' }).waitFor();
    await api('settings/reset', { method: 'POST', body: JSON.stringify({ scope: 'session', session: n, name: 'approve' }) });
  });

  await check('a reload returns to the session, with the whole chat', async () => {
    await page.reload();
    await until(() => document.getElementById('link').textContent === 'Connected');
    await chatHas('That was all');
    await chatHas('hello, my word is marmalade');
  });

  await check('a second session, picked in the list', async () => {
    const s = await (await api('settings/start', { method: 'POST', body: JSON.stringify({ name: 'second' }) })).json();
    await api(`sessions/${s.n}/send`, { method: 'POST', body: JSON.stringify({ text: 'hi there' }) });
    await until((name) => [...document.querySelectorAll('#sessions [role=row]')].some((r) => r.textContent.includes(name)), 'second');
    await page.locator('#sessions [role=row]', { hasText: 'second' }).click();
    await page.waitForURL(new RegExp(`#${s.n}$`));
    await chatHas('Finished: 3 steps');
    await page.goBack();
    await chatHas('That was all');
  });

  await check('a session renamed and hidden in the sessions list', async () => {
    await page.locator('#sessions [role=row]', { hasText: 'second' }).click();
    await page.fill('#sessions .b-rename input', 'renamed');
    await page.click('#sessions .b-rename button');
    await until(() => [...document.querySelectorAll('#sessions [role=row]')].some((r) => r.textContent.includes('renamed')));
    await page.click('#sessions .b-hide');
    await until(() => ![...document.querySelectorAll('#sessions [role=row]')].some((r) => r.textContent.includes('renamed')));
    const list = await cmd('list'), all = await cmd('list', '--all');
    ok(!/renamed/.test(list.stdout) && /renamed/.test(all.stdout), `list: ${list.stdout} --all: ${all.stdout}`);
    await page.goBack();
    await chatHas('That was all');
  });

  await check('after a restart the page comes back on its own', async () => {
    expected = true;
    await halt();
    await until(() => document.getElementById('link').textContent !== 'Connected', null, 20000);
    await start();
    await until(() => document.getElementById('link').textContent === 'Connected', null, 20000);
    expected = false;
    await say('after the restart');
    await chatHas('after the restart');
  });

  await check('no CSP violation and no console error', async () => {
    const csp = await page.evaluate(() => window.__csp);
    ok(!csp.length, csp.join('; '));
    ok(!errors.length, errors.join('; '));
  });
} catch (err) {
  results.push(false);
  console.log('ERROR ' + String(err.message || err).split('\n')[0]);
} finally {
  stopping = true;
  await browser?.close();
  await halt();
  model.close();
  if (!process.env.KEEP) rmSync(home, { recursive: true, force: true });
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `FAIL: ${failed} of ${results.length}` : `PASS: all ${results.length}`);
process.exitCode = failed ? 1 : 0;
