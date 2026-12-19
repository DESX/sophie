// The bottom of the page: text entry, Send, Stop, and notify when idle.
import { $, client, page } from './page.js';

const drafts = new Map(); // session id or '' -> unsent text
let shown = '';           // whose draft is in the box
let targets = [];         // who hears when the picked session stops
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
      const out = await client.command([...args, '--', text]);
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

// told shows who hears when the session stops, and whether it runs elsewhere.
function told() {
  const c = page.row || {};
  targets = String(c.notify || '').split(',').map((s) => s.trim()).filter((s) => s && s !== 'none');
  $('notify').checked = targets.includes('person');
  const others = targets.filter((t) => t !== 'person');
  $('notify-also').textContent = others.length ? 'and ' + others.join(', ') : '';
  $('connect').classList.toggle('away', !c.context || c.context === 'local');
}

function moved() {
  const box = $('text');
  const now = page.session || '';
  if (now === shown) return;
  if (box.value) drafts.set(shown, box.value); else drafts.delete(shown);
  box.value = drafts.get(now) || '';
  shown = now;
  box.placeholder = now ? 'Message' : 'Message a new session';
  told();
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
    if (await page.run('session', 'notify', page.session, to.join(',') || 'none') === null) told(); // it did not work: show what is true
  });

  page.addEventListener('session', moved);
  page.addEventListener('row', told);
  client.addEventListener('notify', (e) => notified(e.detail));
}
