// The bottom of the page: text entry, Send, Stop, and notify when idle.
import { $, client, page } from './page.js';

const drafts = new Map(); // session id or '' -> unsent text
let shown = '';           // whose draft is in the box
let targets = [];         // who hears when the picked session stops
let round = 0;
let timer = 0;
let sending = false;

async function send() {
  const box = $('text');
  const text = box.value;
  if (!text.trim() || sending || client.readOnly) return;
  const id = page.session;
  sending = true;
  box.value = '';
  drafts.delete(id || '');
  try {
    if (id) {
      await client.command(['session', 'send', id, text]);
    } else {
      const args = ['session', 'start'];
      if (page.folder) args.push('--path', page.folder);
      if ($('notify').checked) args.push('--notify', 'person');
      const out = await client.command([...args, text]);
      if (page.session === null) page.select(out.trim());
    }
  } catch (err) {
    // Give the text back, unless something new was typed meanwhile.
    if ((page.session || '') === (id || '')) {
      if (!box.value) box.value = text;
    } else if (!drafts.get(id || '')) {
      drafts.set(id || '', text);
    }
    page.fail(err);
  } finally {
    sending = false;
  }
}

// status reads the few fields of the session that this part shows.
async function status() {
  const mine = ++round;
  const id = page.session;
  if (!id) return;
  try {
    const { rows } = await client.get('view/status', { 'p.session': id });
    if (mine !== round || !rows.length) return;
    const c = rows[0].cells;
    targets = String(c.notify || '').split(',').map((s) => s.trim()).filter((s) => s && s !== 'none');
    $('notify').checked = targets.includes('person');
    const others = targets.filter((t) => t !== 'person');
    $('notify-also').textContent = others.length ? 'and ' + others.join(', ') : '';
    $('connect').classList.toggle('away', !c.context || c.context === 'local');
  } catch (err) {
    if (mine === round && client.state === 'live') page.fail(err);
  }
}

// A burst of turns leads to one request at a time, at a steady pace.
function soon() {
  if (!timer) timer = setTimeout(async () => { await status(); timer = 0; }, 300);
}

function moved() {
  const box = $('text');
  const now = page.session || '';
  if (now === shown) return;
  if (box.value) drafts.set(shown, box.value); else drafts.delete(shown);
  box.value = drafts.get(now) || '';
  shown = now;
  box.placeholder = now ? 'Message' : 'Message a new session';
  targets = [];
  $('notify').checked = false;
  $('notify-also').textContent = '';
  $('connect').classList.add('away');
  status();
}

async function askPermission() {
  if (!('Notification' in window)) return page.fail('This browser cannot show notifications. The page will show a message instead.');
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission === 'denied') page.fail('Notifications are blocked for this page in the browser. The page will show a message instead.');
}

function notified({ session, name, text }) {
  const title = `${name || session} stopped`;
  if ('Notification' in window && Notification.permission === 'granted') {
    // One tag for each session: two open pages do not show it twice.
    const n = new Notification(title, { body: text || '', tag: 'sophie-' + session });
    n.onclick = () => { window.focus(); page.select(session); n.close(); };
  } else {
    page.fail(text ? `${title}: ${text}` : title);
  }
}

export function startComposer() {
  $('text').placeholder = 'Message a new session';
  $('composer').addEventListener('submit', (e) => { e.preventDefault(); send(); });
  $('text').addEventListener('keydown', (e) => {
    // Not while an input method is composing: there Enter picks a word.
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  });
  $('stop').addEventListener('click', () => page.run('session', 'stop', page.session));
  $('connect').addEventListener('click', () => page.run('session', 'connect', page.session));
  $('notify').addEventListener('change', async () => {
    const on = $('notify').checked;
    if (on) askPermission();
    if (!page.session) return; // applied when the session starts
    const others = targets.filter((t) => t !== 'person');
    const to = on ? ['person', ...others] : others;
    await page.run('session', 'notify', page.session, to.join(',') || 'none');
    status();
  });

  page.addEventListener('session', moved);
  client.addEventListener('append', (e) => {
    const s = page.session && 'sessions.' + page.session.slice(1);
    if (s && client.v === null && e.detail.paths.some((p) => p === s || p.startsWith(s + '.'))) soon();
  });
  client.addEventListener('hello', status);
  client.addEventListener('warp', status);
  client.addEventListener('notify', (e) => notified(e.detail));
}
