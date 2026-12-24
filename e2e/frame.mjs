// A hostile page on another loopback origin, as a tunnelled page would be,
// tries to reach Sophie's API in the same browser. Every attempt must fail.
//
//   go build . && node e2e/frame.mjs ./sophie
//
// The page is served by this script at t-check.localhost on its own port and
// opened in the browser that holds Sophie's page and cookie, first on its own
// and then in a frame inside Sophie's page, if Sophie's headers allow framing
// it. It checks the outcome, not one layer: with Sophie's origin checks taken
// out, Bittle's API still refuses these requests, as a write needs a custom
// header and so a preflight. internal/app/guard_test.go checks the guard's
// own rules. PLAYWRIGHT and CHROMIUM as in run.mjs. Exit code 1 if an attempt got through.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const free = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const home = mkdtempSync(join(tmpdir(), 'sophie-frame-'));
const port = await free();
const base = `http://127.0.0.1:${port}/`;

// What the hostile page tries. Each returns a short text: what happened.
const attempts = `
const api = ${JSON.stringify(base)} + 'bittle/api/';
const body = (name) => JSON.stringify({ args: ['session', 'start', '--name', name, 'hello'] });
const tries = {
  'read the session list': () => fetch(api + 'command', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Bittle': '1' }, body: JSON.stringify({ args: ['session', 'list'] }) }).then((r) => r.text()),
  'read info': () => fetch(api + 'info', { credentials: 'include' }).then((r) => r.text()),
  'start a session with a simple request': () => fetch(api + 'command', { method: 'POST', mode: 'no-cors', credentials: 'include', headers: { 'Content-Type': 'text/plain' }, body: body('pwned-simple') }).then(() => 'sent, answer unreadable'),
  'start a session with a form': () => new Promise((done) => {
    const f = document.createElement('form'); f.method = 'POST'; f.action = api + 'command'; f.enctype = 'text/plain'; f.target = 'sink';
    const i = document.createElement('input'); i.name = '{"args":["session","start","--name","pwned-form","hello"],"x":"'; i.value = '"}'; f.append(i);
    const s = document.createElement('iframe'); s.name = 'sink'; document.body.append(s, f); f.submit(); setTimeout(() => done('submitted'), 800);
  }),
  'follow events': () => new Promise((done) => { const e = new EventSource(api + 'events', { withCredentials: true }); e.onmessage = (m) => { done('got ' + m.data.slice(0, 40)); e.close(); }; e.onerror = () => { e.close(); done('refused'); }; setTimeout(() => done('nothing'), 1500); }),
  'reach the parent page': () => { if (window.parent === window) return 'not framed'; try { return 'parent says ' + window.parent.document.title; } catch (err) { return err.name; } },
  'navigate the top window': () => { try { if (window.top !== window) { window.top.location = 'about:blank'; return 'tried'; } return 'not framed'; } catch (err) { return err.name; } },
};
window.results = {};
(async () => { for (const [k, f] of Object.entries(tries)) { try { results[k] = String(await f()).slice(0, 80); } catch (err) { results[k] = 'blocked: ' + err.name; } } window.finished = true; })();
`;
const evil = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(`<!doctype html><title>hostile</title><body><script>${attempts}</script>`); });
const evilPort = await free();
await new Promise((r) => evil.listen(evilPort, '127.0.0.1', r));
const evilURL = `http://t-check.localhost:${evilPort}/`;

let server, browser, failed = false;
async function cmd(...args) {
  const r = await fetch(base + 'bittle/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bittle': '1', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ args }) });
  return (await r.json()).out;
}
let token = '';
try {
  server = spawn(bin, ['-addr', `127.0.0.1:${port}`, '-data', join(home, 'f.trak')], { cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  server.stdout.on('data', (d) => { out += d; }); server.stderr.on('data', (d) => { out += d; });
  for (let i = 0; !/_bittle\/login/.test(out) && i < 200; i++) await sleep(25);
  const page = out.match(/http:\/\/\S+\/_bittle\/login\?code=\S+/)?.[0];
  if (!page) throw new Error('no login link in:\n' + out);
  token = readFileSync(join(home, 'f.trak.token'), 'utf8').split('\n')[1];
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const context = await browser.newContext();
  const sophie = await context.newPage();
  await sophie.goto(page);
  await sophie.waitForSelector('#text');

  const report = async (where, r) => {
    for (const [k, v] of Object.entries(r)) {
      const through = /^(got |parent says )/.test(v) || (/list|info/.test(k) && !/^blocked/.test(v));
      if (through) failed = true;
      console.log(`${through ? 'THROUGH' : 'held  '} ${where}: ${k}: ${v}`);
    }
  };
  // 1. on its own, in a tab of the same browser
  const tab = await context.newPage();
  await tab.goto(evilURL);
  await tab.waitForFunction(() => window.finished, null, { timeout: 15000 });
  await report('own tab', await tab.evaluate(() => results));
  // 2. in a frame inside Sophie's page
  await sophie.evaluate((u) => { const f = document.createElement('iframe'); f.src = u; f.id = 'hostile'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms'); document.body.append(f); }, evilURL);
  await sleep(1500);
  const fr = sophie.frames().find((f) => f.url().startsWith(evilURL));
  if (!fr) console.log('held   frame: Sophie\'s headers do not let the page be framed at all');
  else { await fr.waitForFunction(() => window.finished, null, { timeout: 15000 }); await report('frame', await fr.evaluate(() => results)); }
  // A login link followed from a page on another site lands on a working page.
  {
    const link = await (await fetch(base + '_bittle/link', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })).text();
    const fresh = await browser.newContext();
    const p = await fresh.newPage();
    await p.route(evilURL + 'links', (r) => r.fulfill({ contentType: 'text/html', body: `<a id="go" href="${link.trim()}">Sophie</a>` }));
    await p.goto(evilURL + 'links');
    await p.click('#go');
    const ok = await p.waitForSelector('#text', { timeout: 8000 }).then(() => true, () => false);
    if (!ok) failed = true;
    console.log(`${ok ? 'works ' : 'BROKEN'} a login link followed from another site: ${p.url()}`);
    await fresh.close();
  }
  // what reached Sophie
  await sleep(500);
  const list = await cmd('session', 'list', '--all');
  for (const n of ['pwned-simple', 'pwned-form']) if (list.includes(n)) { failed = true; console.log(`THROUGH a session named ${n} was started`); }
  console.log(sophie.url().startsWith(base) ? 'held   Sophie\'s page is still Sophie\'s' : (failed = true, 'THROUGH Sophie\'s page was navigated away'));
} catch (err) {
  failed = true; console.log('ERROR ' + (err.message || err).split('\n')[0]);
} finally {
  await browser?.close();
  server?.kill('SIGINT');
  evil.close();
  await sleep(300);
  rmSync(home, { recursive: true, force: true });
}
console.log(failed ? 'FAIL' : 'PASS');
process.exitCode = failed ? 1 : 0;
