// What the parts of the page share: the picked session, and how commands run.
import { client } from '/bittle/widgets/bittle.js';

export { client };
export const $ = (id) => document.getElementById(id);

const ID = /^s\d+$/;

class Page extends EventTarget {
  // The picked session's id, such as 's12', or null. Kept in the address, so a
  // reload or a bookmark returns to it.
  session = null;
  // The picked folder: new sessions go there and the table is limited to it.
  folder = '';
  // Asked before leaving a session; returning false stays.
  mayLeave = () => true;

  constructor() {
    super();
    addEventListener('hashchange', () => this.#fromAddress());
  }

  start() { this.#fromAddress(); }

  #fromAddress() {
    const id = location.hash.slice(1);
    this.select(ID.test(id) ? id : null);
  }

  select(id) {
    if (id === this.session) return true;
    if (!this.mayLeave()) {
      history.replaceState(null, '', this.session ? '#' + this.session : location.pathname);
      this.dispatchEvent(new Event('session')); // lists go back to showing the real pick
      return false;
    }
    this.session = id;
    if (location.hash.slice(1) !== (id || '')) history.pushState(null, '', id ? '#' + id : location.pathname);
    this.dispatchEvent(new Event('session'));
    return true;
  }

  setFolder(path) {
    this.folder = path;
    this.dispatchEvent(new Event('folder'));
  }

  fail(err) {
    $('failure').firstElementChild.textContent = err?.message || String(err);
    $('failure').hidden = false;
  }

  // run sends a command as the person. It shows a failure and returns null.
  async run(...args) {
    try {
      return await client.command(args);
    } catch (err) {
      this.fail(err);
      return null;
    }
  }
}
export const page = new Page();
