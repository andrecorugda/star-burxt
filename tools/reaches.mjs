// not-burxt: platform — instantiates the real wasm in a JS host and stands in for the browser APIs the driver calls
// What a component can reach in the page, against a real WebAssembly module: `examples/Editor.sbmx`.
//
//     ./star-build examples/Editor.sbmx editor /tmp/build
//     node tools/reaches.mjs /tmp/build/editor.wasm
//
// **Every assertion here is about the WIRE, not the model.** Each of the nine things comet could not do
// is a call the driver makes into the browser — `writeText`, `fetch` with a method and a body,
// `setSelectionRange`, `preventDefault`, `setPointerCapture` — and a test that only read the state back
// would pass with the driver doing nothing at all, because the module decides the state either way. So
// the browser is faked here at exactly those calls, and what reached each one is what is asserted.
//
// The fake is the stub's usual hazard, and the shared fake DOM records how it bit before: a stub that
// discards what the code reads deletes a branch from every test at once. So every fake below RECORDS
// its arguments, and each assertion reads them.
import { readFileSync } from 'fs';
import { mount } from '../examples/app.js';
import { fakeRoot, checker } from '../examples/fake-dom.mjs';

const { is, done } = checker();
const settle = () => new Promise((r) => setTimeout(r, 15));

// ---- the browser, at the calls the driver makes -------------------------------------------------
const copied = [];
const fetched = [];
const listeners = {};
const docListeners = {};
const intervals = [];
const frames = [];
const stored = {};

const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
define('navigator', { platform: 'Linux x86_64', userAgent: 'node',
  clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } });
define('location', { href: 'https://play.example/edit#one', origin: 'https://play.example',
  pathname: '/edit', search: '', hash: '#one' });
define('history', { pushState() {} });
define('document', {
  visibilityState: 'visible', cookie: '',
  addEventListener: (k, fn) => (docListeners[k] ||= []).push(fn),
  removeEventListener: (k, fn) => { docListeners[k] = (docListeners[k] || []).filter((f) => f !== fn); },
  querySelector: (sel) => (sel === 'meta[name="csrf-token"]' ? { getAttribute: () => 'tok-123' } : null),
});
define('localStorage', { setItem: (k, v) => { stored[k] = v; }, getItem: (k) => stored[k] ?? null });
define('addEventListener', (k, fn) => (listeners[k] ||= []).push(fn));
define('removeEventListener', (k, fn) => { listeners[k] = (listeners[k] || []).filter((f) => f !== fn); });
define('setInterval', (fn, ms) => { intervals.push({ fn, ms, live: true }); return intervals.length; });
define('clearInterval', (h) => { if (intervals[h - 1]) intervals[h - 1].live = false; });
define('requestAnimationFrame', (fn) => { frames.push(fn); return frames.length; });
define('AbortController', class { constructor() { this.signal = {}; } abort() {} });
define('fetch', (url, options = {}) => {
  fetched.push({ url, ...options });
  return Promise.resolve({ text: () => Promise.resolve('{"ok":true}') });
});

// The editor field, as `querySelector('.ed')` finds it. Its value IS the model's text, because that
// is what the reconciler makes it before any command runs — a `Select` after an insert measures the
// text with the insert in it, and a fake holding the old text would measure the wrong string.
let model = () => ({ text: '' });
const field = {
  get value() { return model().text; },
  set value(_) {},
  selectionStart: 0, selectionEnd: 0, focused: 0, selected: null,
  focus() { this.focused++; },
  setSelectionRange(a, b) { this.selected = [a, b]; this.selectionStart = a; this.selectionEnd = b; },
  closest: (sel) => (sel === '.ed' ? field : null),
};

const root = fakeRoot({ fields: { '.ed': field } });
const app = await mount({
  wasm: readFileSync(process.argv[2] || 'editor.wasm'), root, component: 'editor', initial: '{}',
});
model = () => JSON.parse(app.state);
const keydown = (ev) => {
  const e = { ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, prevented: 0,
    target: field, preventDefault() { this.prevented++; }, ...ev };
  for (const fn of [...(listeners.keydown || [])]) fn(e);
  return e;
};

// The handler indices, in the order the document's `on:` bindings appear.
const H = { copy: 0, insert: 1, wrap: 2, remove: 3, pick: 4, edit: 5, split: 6, drop: 8 };

// ---- 9: a textarea's first blank line ----------------------------------------------------------
//
// The field's text starts `\n\nfn main`. The parser eats ONE newline after `<textarea>`, so the page
// must carry three for the field to hold two.
is('a textarea is rendered with a newline for the parser to eat, then its own text',
   /<textarea[^>]*>\n\n\nfn main/.test(app.html), true);

// ---- 6 and 8: conditions said once at start --------------------------------------------------
await settle();
is('a Location watch answers on mount, with the origin', model().origin, 'https://play.example');
is('... and the hash', model().hash, '#one');
location.hash = '#two';
location.href = 'https://play.example/edit#two';
(listeners.hashchange || []).forEach((fn) => fn());
is('a hash change reaches the component', model().hash, '#two');
is('a Visibility watch answers on mount', model().hidden, false);
is('the poll runs while the tab is visible', intervals.filter((t) => t.live).length, 1);
document.visibilityState = 'hidden';
(docListeners.visibilitychange || []).forEach((fn) => fn());
is('hiding the tab reaches the component', model().hidden, true);
is('... and the poll it no longer asks for is STOPPED', intervals.filter((t) => t.live).length, 0);
document.visibilityState = 'visible';
(docListeners.visibilitychange || []).forEach((fn) => fn());
is('showing it again starts the poll again', intervals.filter((t) => t.live).length, 1);

// ---- 1: the clipboard ------------------------------------------------------------------------
const indented = 'fn main() {\n\tprint("hi");\n}\n';
root.fire('input', H.edit, { value: indented });
root.fire('click', H.copy);
await settle();
is('Copy puts the text on the clipboard EXACTLY, tabs and all', copied[0], indented);
is('... and the outcome arrives under the author\'s tag', model().note, 'copied');

// ---- 2 and 3: a file, read, refused or uploaded with a method ----------------------------------
const file = (name, type, size) => ({ name, type, size,
  arrayBuffer: () => Promise.resolve(new Uint8Array(size).fill(65).buffer) });
const limit = { 'data-star-max-bytes': '65536' };
root.fire('change', H.pick, { on: 'file', type: 'file', attrs: limit,
  files: [file('huge.png', 'image/png', 70000)] });
await settle();
is('a file over `max-bytes` is REFUSED, and still arrives so the component can say so',
   model().note, 'huge.png is larger than 64 KB');
is('... and nothing is uploaded', fetched.length, 0);

root.fire('change', H.pick, { on: 'file', type: 'file', attrs: limit,
  files: [file('cat.png', 'image/png', 3)] });
await settle();
const put = fetched[0] || {};
is('a picked file is uploaded with the method the component chose', put.method, 'PUT');
is('... to its URL', put.url, '/assets/cat.png');
is('... as the FILE itself, not base64 handed back through the module', put.body && put.body.name, 'cat.png');
is('... under its own content type', put.headers && put.headers['content-type'], 'image/png');
is('... with the CSRF token a write needs', put.headers && put.headers['x-csrf-token'], 'tok-123');
is('... and the reply arrives', model().note, 'uploaded cat.png');

const dropped = root.fire('drop', H.drop, { on: 'file', attrs: limit, drop: [file('dog.gif', 'image/gif', 2)] });
await settle();
is('a DROPPED file arrives the same way', model().asset, 'dog.gif');
is('... and the browser is stopped from opening it', dropped.prevented > 0, true);
const over = root.fire('dragover', H.drop, { on: 'file', attrs: limit });
is('dragging over a drop zone is allowed, which is what makes it a drop zone', over.prevented, 1);

root.fire('click', H.remove);
await settle();
const del = fetched[fetched.length - 1] || {};
is('a DELETE goes out as a DELETE', del.method, 'DELETE');
is('... with no body', del.body, undefined);
is('... and no content type, because there is nothing to describe', del.headers['content-type'], undefined);
is('... but WITH the token, because a delete is a write', del.headers['x-csrf-token'], 'tok-123');

// ---- 4: the caret, read and set, in bytes ------------------------------------------------------
//
// `é` is two bytes and one UTF-16 unit, so an offset converted in only one direction lands one place
// off — and every test written in ASCII passes.
const accented = 'héllo world';
root.fire('input', H.edit, { value: accented });
field.selectionStart = field.selectionEnd = 5;           // after `héllo`, in UTF-16 units
root.fire('click', H.insert);
await settle();
is('Caret reports the selection in BYTES, so the insert lands after `héllo`',
   model().text, 'héllo[image] world');
await settle();
is('Select puts the caret after the insert, converted back to UTF-16', String(field.selected), '12,12');

// ---- 5: claimed keys, with modifiers -------------------------------------------------------------
const code = 'a\nb';
root.fire('input', H.edit, { value: code });
field.selectionStart = field.selectionEnd = 2;
const tab = keydown({ key: 'Tab' });
is('Tab inside the editor is CLAIMED: its default is prevented', tab.prevented, 1);
is('... and it indents at the caret', model().text, 'a\n    b');
await settle();
is('... and the caret follows the indent', String(field.selected), '6,6');
const elsewhere = keydown({ key: 'Tab', target: { closest: () => null } });
is('Tab OUTSIDE the editor is not claimed, so focus still moves', elsewhere.prevented, 0);
const back = keydown({ key: 'Tab', shiftKey: true });
is('Shift+Tab is not Tab', back.prevented, 1);
is('... it outdents', model().text, 'a\nb');
const plainS = keydown({ key: 's' });
is('a plain `s` is not Mod+s', plainS.prevented, 0);
const save = keydown({ key: 's', ctrlKey: true });
is('Mod+s is Ctrl+S off a Mac, and claimed', save.prevented, 1);
is('... and it reaches the component', model().note, 'saved');
is('... whose `after` stored the text', stored['star.editor'], 'a\nb');
const cmdS = keydown({ key: 's', metaKey: true });
is('Cmd+S is NOT Mod+s off a Mac', cmdS.prevented, 0);
const run = keydown({ key: 'Enter', ctrlKey: true });
is('Mod+Enter is claimed in the editor', run.prevented, 1);
is('... and runs', model().note, 'ran');

// ---- 7: a drag, with the pointer captured ------------------------------------------------------
const down = root.fire('pointerdown', H.split, { on: 'track', at: [400, 10], pointerId: 7 });
is('pointerdown on a tracked element captures the pointer', down.el.captured, 7);
is('... and the drag has begun', model().dragging, true);
root.fire('pointermove', H.split, { on: 'track', at: [410, 10], pointerId: 7 });
root.fire('pointermove', H.split, { on: 'track', at: [430, 10], pointerId: 7 });
root.fire('pointermove', H.split, { on: 'track', at: [450, 10], pointerId: 7 });
is('moves wait for the animation frame', model().width, 400);
frames.splice(0).forEach((f) => f());
is('three moves in one frame are ONE delivery, at the last position', model().width, 450);
root.fire('pointermove', H.split, { on: 'track', at: [999, 10], pointerId: 8 });
frames.splice(0).forEach((f) => f());
is('another pointer does not move this drag', model().width, 450);
root.fire('pointerup', H.split, { on: 'track', at: [460, 10], pointerId: 7 });
is('pointerup ends the drag, at where it was let go', `${model().dragging} ${model().width}`, 'false 460');
root.fire('pointermove', H.split, { on: 'track', at: [600, 10], pointerId: 7 });
frames.splice(0).forEach((f) => f());
is('a move after the drag ended changes nothing', model().width, 460);

// ---- a handler fires for the event it names, and for nothing else ------------------------------
//
// **star v0.2.0 ran a handler for every event reaching its element** — 0 → 11 → 17 on a counter — and
// the two events added here are made of several DOM ones, which is exactly where that discipline could
// leak back in. So each is fired the events it is NOT, and must not move.
{
  const before = app.state;
  for (const kind of ['click', 'mouseover', 'mousedown', 'focus', 'change', 'drop']) {
    root.fire(kind, H.split, { on: 'track', at: [700, 10], pointerId: 9 });
  }
  frames.splice(0).forEach((f) => f());
  is('a tracked element ignores click, mouseover, mousedown, focus, change and drop', app.state, before);
  const uploads = fetched.length;
  for (const kind of ['click', 'pointerdown', 'pointerup', 'mouseover', 'input']) {
    root.fire(kind, H.pick, { on: 'file', type: 'file', attrs: limit, files: [file('x.png', 'image/png', 1)] });
  }
  await settle();
  is('a file element reads files on change or drop only — never on click or a pointer', fetched.length, uploads);
  const copies = copied.length;
  for (const kind of ['pointerdown', 'pointerup', 'mouseover', 'mousedown', 'focus', 'keydown']) {
    root.fire(kind, H.copy, { on: 'click' });
  }
  await settle();
  is('`on:click` runs on a click and on none of the nine other events a real click is made of',
     copied.length, copies);
}

// ---- the `aria-*` value -------------------------------------------------------------------------
is('aria-pressed carries a VALUE, not a presence decision', /aria-pressed="false"/.test(app.html), true);
root.fire('click', H.wrap);
is('... and it changes with the state', /aria-pressed="true"/.test(app.html), true);

done('every reach checks');
