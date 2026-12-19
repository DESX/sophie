// Panes that resize by dragging, and tabs. Sizes are remembered per browser.

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('sophie.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem('sophie.' + key, JSON.stringify(value)); } catch { /* private window */ }
  },
};
export { store };

// splitter makes `bar` resize `pane`. axis is 'x' or 'y'; sign is +1 when
// moving the pointer right/down grows the pane. Below `min` the pane snaps
// shut; the bar stays, so it can be dragged back or double-clicked open.
export function splitter(bar, pane, { key, axis, sign = 1, initial, min, max, collapsible = false }) {
  const dim = axis === 'x' ? 'width' : 'height';
  let open = initial; // the last size that was not shut
  let size = initial;

  function apply(px) {
    const limit = Math.max(min, max());
    if (collapsible && px < min / 2) size = 0;
    else size = Math.min(limit, Math.max(min, px));
    if (size > 0) open = size;
    pane.style[dim] = size + 'px';
    pane.classList.toggle('shut', size === 0);
    bar.setAttribute('aria-valuenow', String(Math.round(size)));
  }
  function save() { store.set(key, { size, open }); }

  const saved = store.get(key, null);
  if (saved && Number.isFinite(saved.size) && Number.isFinite(saved.open)) {
    open = saved.open;
    size = saved.size;
  }
  bar.tabIndex = 0;
  bar.setAttribute('role', 'separator');
  bar.setAttribute('aria-orientation', axis === 'x' ? 'vertical' : 'horizontal');
  apply(size);

  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const from = axis === 'x' ? e.clientX : e.clientY;
    const start = size;
    let at = from;
    let frame = 0;
    const draw = () => { frame = 0; apply(start + sign * (at - from)); };
    // The pointer reports more often than the screen draws.
    const move = (m) => {
      at = axis === 'x' ? m.clientX : m.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const up = () => {
      if (frame) { cancelAnimationFrame(frame); draw(); }
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      bar.removeEventListener('pointercancel', up);
      if (size === 0 && start > 0) open = start; // reopen at the size it had
      save();
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
  });
  bar.addEventListener('dblclick', () => {
    if (!collapsible) return;
    const reopen = open;
    apply(size === 0 ? reopen : 0);
    save();
  });
  bar.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const along = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    if (!step || !along.includes(e.key)) return;
    e.preventDefault();
    // From shut, one step opens; from the minimum, one step inwards shuts.
    if (size === 0) apply(sign * step > 0 ? open : 0);
    else if (collapsible && size === min && sign * step < 0) apply(0);
    else apply(size + sign * step * 24);
    save();
  });
  addEventListener('resize', () => { if (size > 0) apply(size); });
}

// tabs wires a role=tablist whose buttons name their panel in aria-controls.
// onShow(id) runs whenever a panel is shown.
export function tabs(list, key, onShow = () => {}) {
  const buttons = [...list.querySelectorAll('[role=tab]')];
  function show(id, remember = true) {
    const pick = buttons.find((b) => b.getAttribute('aria-controls') === id) || buttons[0];
    for (const b of buttons) {
      const on = b === pick;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      document.getElementById(b.getAttribute('aria-controls')).hidden = !on;
    }
    const shown = pick.getAttribute('aria-controls');
    if (remember) store.set(key, shown);
    onShow(shown);
  }
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[role=tab]');
    if (b) show(b.getAttribute('aria-controls'));
  });
  list.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = buttons.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const next = buttons[(i + d + buttons.length) % buttons.length];
    show(next.getAttribute('aria-controls'));
    next.focus();
  });
  show(store.get(key, null), false);
  return { show };
}
