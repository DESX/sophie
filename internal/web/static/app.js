// Puts the page together. Everything that shows or changes engine data is a
// Bittle widget; this file connects them to the picked session.
import { $, client, page } from './page.js';
import { splitter, tabs } from './layout.js';
import { startSessions } from './sessions.js';
import { startComposer } from './composer.js';
import { startDialogs } from './dialogs.js';

// Top bar

function link() {
  const [level, text] = {
    live: ['ok', 'Connected'],
    lost: ['bad', 'Offline'],
  }[client.state] || ['warn', 'Connecting'];
  $('link').dataset.level = level;
  $('link').textContent = text;
  writable();
}

function hello() {
  const info = client.info;
  if (!info) return;
  $('app').textContent = info.app;
  $('version').textContent = info.version;
}

// While in the past or not connected, everything that writes is switched off.
function writable() {
  const off = client.readOnly;
  for (const el of document.querySelectorAll('[data-write]')) el.disabled = off;
  // Stop only while there is something to stop. Unknown (not read yet)
  // counts as busy, so that Stop is never missing when it is needed.
  if (!page.session || !busy()) $('stop').disabled = true;
}

let liveState = null; // the picked session's state from live events, faster than its row
const busy = () => (liveState ?? page.row?.state ?? 'busy') !== 'idle';

const HINT = $('hint').textContent;
function warp() {
  const past = client.v !== null;
  document.body.classList.toggle('past', past);
  $('hint').textContent = past ? 'Read only: this is the past' : HINT;
  writable();
}

// Centre

const followers = [...document.querySelectorAll('#session :is(bittle-status, bittle-timing, bittle-chat)'), $('approval')];
const editor = document.querySelector('#settings-panel bittle-settings');

// point moves the centre to the picked session. A widget on a tab that is not
// shown loads nothing until it is.
function point() {
  liveState = null;
  const id = page.session;
  $('none').hidden = !!id;
  $('session').hidden = !id;
  const set = (el, attr) => { if (id) el.setAttribute(attr, id); else el.removeAttribute(attr); };
  for (const el of followers) set(el, 'session');
  set(editor, 'scope');
  writable();
  hideButton();
}

const isHidden = () => page.row?.hidden === 'yes';

// One button, so that nothing moves: it hides the session or puts it back.
function hideButton() {
  $('hide').textContent = isHidden() ? 'Unhide session' : 'Hide session';
}

const unapplied = () => [...document.querySelectorAll('bittle-settings')].some((s) => s.dirty);

function start() {
  splitter($('left-bar'), $('left'), {
    key: 'left', axis: 'x', initial: 300, min: 180, max: () => innerWidth - 320, collapsible: true,
  });
  splitter($('composer-bar'), $('composer'), {
    key: 'composer', axis: 'y', sign: -1, initial: 130, min: 84, max: () => innerHeight * 0.5,
  });
  tabs($('views'), 'centre.tab');

  page.mayLeave = () => !editor.dirty || confirm('Settings were changed but not applied. Leave them?');
  addEventListener('beforeunload', (e) => { if (unapplied()) e.preventDefault(); });

  startSessions();
  startComposer();
  startDialogs();

  page.addEventListener('session', point);
  page.addEventListener('row', () => { liveState = null; hideButton(); writable(); });
  client.addEventListener('live', (e) => {
    if (e.detail.session !== page.session || client.v !== null) return;
    const was = busy();
    liveState = e.detail.state;
    if (busy() !== was) writable();
  });
  $('hide').addEventListener('click', () => {
    page.run('session', isHidden() ? 'unhide' : 'hide', page.session);
  });
  $('failure').querySelector('button').addEventListener('click', () => { $('failure').hidden = true; });

  client.addEventListener('state', link);
  client.addEventListener('warp', warp);
  client.addEventListener('hello', hello);
  page.start();
  link();
  hello();
}
start();
