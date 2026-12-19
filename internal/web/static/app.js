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
    lost: ['bad', 'Connection lost, retrying'],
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

async function fakeHelp() {
  try {
    const all = await client.get('backends');
    $('fake-help').hidden = !all.some((b) => b.kind === 'fake' && b.default);
  } catch { /* only a hint */ }
}

// While in the past or not connected, everything that writes is switched off.
function writable() {
  const off = client.readOnly;
  for (const el of document.querySelectorAll('[data-write]')) el.disabled = off;
  $('tree').readOnly = off;
}

let warps = 0;
async function warp() {
  const mine = ++warps;
  const v = client.v;
  $('past').hidden = v === null;
  writable();
  hiddenNote();
  if (v === null) return;
  $('past-text').textContent = 'This is the past. Nothing can be changed here.';
  try {
    const { time } = await client.get('version', { v });
    if (mine !== warps) return;
    $('past-text').textContent = `This is ${new Date(time).toLocaleString()}. Nothing can be changed here.`;
  } catch { /* the bar without a time is still right */ }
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
  hiddenNote();
}

function hiddenNote() {
  $('hidden-note').hidden = client.v !== null || !page.session || !isHidden(page.session);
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
  page.addEventListener('sessions', hiddenNote);
  $('hide').addEventListener('click', () => hide(page.session));
  $('unhide').addEventListener('click', () => page.run('session', 'unhide', page.session));
  $('now').addEventListener('click', () => { client.v = null; });
  $('failure').querySelector('button').addEventListener('click', () => { $('failure').hidden = true; });

  client.addEventListener('state', link);
  client.addEventListener('warp', warp);
  client.addEventListener('hello', () => { hello(); fakeHelp(); });
  client.addEventListener('backend', fakeHelp);
  page.start();
  link();
  hello();
  if (client.state === 'live') fakeHelp();
}
start();
