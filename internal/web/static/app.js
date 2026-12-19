// Puts the page together. Everything that shows or changes engine data is a
// Bittle widget; this file connects them to the picked session.
import { $, client, page } from './page.js';
import { splitter, tabs } from './layout.js';
import { startSessions, isHidden, hide } from './sessions.js';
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
  if (!page.session) $('stop').disabled = true;
  $('tree').readOnly = off;
}

const HINT = $('hint').textContent;
let warps = 0;
async function warp() {
  const mine = ++warps;
  const v = client.v;
  const past = v !== null;
  document.body.classList.toggle('past', past);
  $('now').hidden = !past;
  $('hint').textContent = past ? 'Read only: this is the past' : HINT;
  writable();
  hideButton();
  if (!past) return;
  try {
    const { time } = await client.get('version', { v });
    if (mine === warps) $('hint').textContent = `Read only: this is ${new Date(time).toLocaleString()}`;
  } catch { /* the line without a time is still right */ }
}

// Centre

const widgets = { 'chat-panel': 'session', 'log-panel': 'session', 'settings-panel': 'scope' };
let panel = 'chat-panel';

// point moves a widget to the picked session. Only the tab on show follows it,
// so a hidden log does not load a long session for nothing.
function point() {
  const id = page.session;
  $('none').hidden = !!id;
  $('session').hidden = !id;
  const set = (el, attr) => {
    if (!id) el.removeAttribute(attr);
    else if (el.getAttribute(attr) !== id) el.setAttribute(attr, id);
  };
  for (const name of ['status', 'strip', 'approval']) set($(name), 'session');
  set($(panel).firstElementChild, widgets[panel]);
  writable();
  hideButton();
}

// One button, so that nothing moves: it hides the session or puts it back.
function hideButton() {
  $('hide').textContent = page.session && isHidden(page.session) ? 'Unhide session' : 'Hide session';
}

const editor = () => $('settings-panel').firstElementChild;

function start() {
  splitter($('left-bar'), $('left'), {
    key: 'left', axis: 'x', initial: 300, min: 180, max: () => innerWidth - 320, collapsible: true,
  });
  splitter($('composer-bar'), $('composer'), {
    key: 'composer', axis: 'y', sign: -1, initial: 130, min: 84, max: () => innerHeight * 0.6,
  });
  tabs($('views'), 'centre.tab', (id) => { panel = id; point(); });

  page.mayLeave = () => !editor().dirty || confirm('Settings were changed but not applied. Leave them?');
  addEventListener('beforeunload', (e) => { if (editor().dirty) e.preventDefault(); });

  startSessions();
  startComposer();
  startDialogs();

  page.addEventListener('session', point);
  page.addEventListener('sessions', hideButton);
  $('hide').addEventListener('click', () => {
    if (isHidden(page.session)) page.run('session', 'unhide', page.session);
    else hide(page.session);
  });
  $('now').addEventListener('click', () => { client.v = null; });
  $('failure').querySelector('button').addEventListener('click', () => { $('failure').hidden = true; });

  client.addEventListener('state', link);
  client.addEventListener('warp', warp);
  client.addEventListener('hello', hello);
  page.start();
  link();
  hello();
}
start();
