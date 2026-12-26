// not-burxt: platform — drives a real Chrome through its DevTools pipe, because only a browser runs Tailwind, Bootstrap and Shoelace from their CDNs
// Three UI libraries on three star apps, in a real browser, with real input.
//
//     ./star-build examples/WithTailwind.sbmx tailwind /tmp/build
//     ./star-build examples/WithBootstrap.sbmx bootstrap /tmp/build
//     ./star-build examples/WithShoelace.sbmx shoelace /tmp/build
//     node tools/libraries.mjs /tmp/build [--shots DIR]
//     node tools/libraries.mjs --prove-it /tmp/build   # the v0.3.0 reconciler: must FAIL, exits 0 when it does
//
// **Needs the network**: each page loads its library from the CDN exactly as `examples/with-*.html`
// says, pinned to a version and checked by its integrity hash. A run with no network fails at the first
// library and says which one, rather than passing over pages with no library on them.
//
// What it asserts is what the LIBRARY did, read back from the page: a Tailwind utility's computed
// colour before and after the model toggles dark mode, a three-column grid becoming one on a narrow
// screen, Bootstrap's validation colour on a field the model judged, and Shoelace's own elements —
// typed into in the middle of their text without the caret moving, a rating clicked, a switch, a
// dialog opened and closed by the model. Every input goes through `Input.dispatch*Event`, the browser's
// own pipeline, as in `tools/clicks.mjs`: a synthetic `dispatchEvent` would test a different event.
//
// No dependency: Chrome's DevTools protocol over a pipe, and node's own `http` for the page — the same
// shape as `tools/clicks.mjs`.
import { spawn, execSync } from 'child_process';
import { createServer } from 'http';
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { homedir } from 'os';

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, '..', 'examples');
const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shots = shotsAt >= 0 ? args[shotsAt + 1] : null;
const proveIt = args.includes('--prove-it');
const build = args.find((a, i) => !a.startsWith('--') && (shotsAt < 0 || i !== shotsAt + 1)) || '/tmp/build';
if (shots) mkdirSync(shots, { recursive: true });

const page = (name) => readFileSync(join(examples, name));
const files = {
  '/app.js': ['text/javascript', page('app.js')],
  // **The control is the v0.3.0 reconciler**, read out of git at that tag: it removed every attribute
  // the new markup lacked, so it closes an `sl-details` the person opened. It must fail here.
  '/reconcile.js': ['text/javascript', proveIt
    ? execSync('git show v0.3.0:examples/reconcile.js', { cwd: join(here, '..') }) : page('reconcile.js')],
  '/with-tailwind.html': ['text/html', page('with-tailwind.html')],
  '/with-bootstrap.html': ['text/html', page('with-bootstrap.html')],
  '/with-shoelace.html': ['text/html', page('with-shoelace.html')],
  '/WithShoelace.css': ['text/css', page('WithShoelace.css')],
  '/tailwind.wasm': ['application/wasm', readFileSync(join(build, 'tailwind.wasm'))],
  '/bootstrap.wasm': ['application/wasm', readFileSync(join(build, 'bootstrap.wasm'))],
  '/shoelace.wasm': ['application/wasm', readFileSync(join(build, 'shoelace.wasm'))],
};
const server = createServer((req, res) => {
  const hit = files[req.url.split('?')[0]];
  if (!hit) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': hit[0] });
  res.end(hit[1]);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const findChrome = () => {
  if (process.env.CHROME) return process.env.CHROME;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execSync(`command -v ${name}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
    catch {}
  }
  for (const root of [join(homedir(), '.cache/puppeteer/chrome'), join(homedir(), '.cache/ms-playwright')]) {
    if (!existsSync(root)) continue;
    for (const v of readdirSync(root).sort().reverse()) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        if (existsSync(join(root, v, sub))) return join(root, v, sub);
      }
    }
  }
  throw new Error('no Chrome: set CHROME, or install google-chrome');
};

// The profile is removed on the way out: every run used to leave a Chrome profile in /tmp.
const profile = `/tmp/star-libraries-${process.pid}`;
const chrome = spawn(findChrome(), [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--no-sandbox', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let nextId = 0;
const waiting = new Map();
let buffered = '';
chrome.stdio[4].on('data', (chunk) => {
  buffered += chunk.toString();
  let at;
  while ((at = buffered.indexOf('\0')) >= 0) {
    const msg = JSON.parse(buffered.slice(0, at));
    buffered = buffered.slice(at + 1);
    if (msg.id !== undefined && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    }
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++nextId;
  waiting.set(id, { resolve, reject });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
});
const finish = (code) => {
  try { chrome.kill('SIGKILL'); } catch {}
  server.close();
  setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); }, 300);
};
setTimeout(() => { console.log('  FAIL timed out'); finish(1); }, 120000).unref();

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const on = (method, params) => send(method, params, sessionId);
const value = async (expr) => {
  const r = await on('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`${expr}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const size = (width, height) => on('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

let failures = 0;
const is = (what, got, want) => {
  const ok = String(got) === String(want);
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `\n       got  ${got}\n       want ${want}`}`);
};
const until = async (expr, what, tries = 200) => {
  for (let i = 0; i < tries; i++) { if (await value(expr)) return true; await sleep(50); }
  is(what, 'never', 'within 10s');
  return false;
};
const open = async (path, ready, what) => {
  await on('Page.navigate', { url: base + path });
  await sleep(200);
  return until(`!!(document.body && document.body.dataset.mounted === 'yes' && (${ready}))`, what);
};
const shoot = async (name) => {
  if (!shots) return;
  await sleep(400);
  const { data } = await on('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(shots, name), Buffer.from(data, 'base64'));
  console.log(`       wrote ${join(shots, name)}`);
};

// `find` is an expression yielding an element — it may reach into a shadow root — and the mouse goes to
// the point `fx`, `fy` of the way across it.
const point = (find, fx = 0.5, fy = 0.5) => value(`(() => { const r = (${find}).getBoundingClientRect();
  return { x: r.left + r.width * ${fx}, y: r.top + r.height * ${fy} }; })()`);
const mouse = (type, { x, y }, extra = {}) => on('Input.dispatchMouseEvent', { type, x, y, ...extra });
const click = async (find, fx, fy) => {
  const at = await point(find, fx, fy);
  await mouse('mouseMoved', at);
  await mouse('mousePressed', at, { button: 'left', buttons: 1, clickCount: 1 });
  await mouse('mouseReleased', at, { button: 'left', buttons: 0, clickCount: 1 });
  await sleep(150);
};
const type = async (text) => {
  for (const ch of text) {
    await on('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch });
    await on('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
  }
  await sleep(150);
};
const style = (selector, prop) => value(`getComputedStyle(document.querySelector('${selector}')).${prop}`);

// ---- Tailwind ---------------------------------------------------------------------------------------
console.log('Tailwind (examples/WithTailwind.sbmx)');
await size(1200, 800);
if (await open('/with-tailwind.html',
  `getComputedStyle(document.querySelector('main')).backgroundColor !== 'rgba(0, 0, 0, 0)'`,
  'Tailwind loads from its CDN and styles the page (needs network)')) {
  // Tailwind 4 writes its palette in OKLCH, so a colour is compared with itself rather than with an RGB
  // literal: what matters is that a utility applied, and that the model's dark class changed it.
  const light = await style('main', 'backgroundColor');
  is('a utility class is styled: `bg-slate-50` is a light OKLCH colour', /^oklch\(0\.9/.test(light), true);
  is('`md:grid-cols-3` is three columns on a wide screen',
    (await style('.plans', 'gridTemplateColumns')).split(' ').length, 3);
  await click(`document.querySelectorAll('.plans > button')[2]`);
  is('clicking a plan reaches the model', (await value(`document.querySelector('.total').textContent`)).startsWith('$120'), true);
  is('and the model\'s classes reach Tailwind: the chosen card is ringed',
    (await style('.plans > button:nth-child(3)', 'boxShadow')) !== 'none', true);
  await shoot('tailwind-light.png');
  await click(`document.querySelector('.theme')`);
  const dark = await style('main', 'backgroundColor');
  is('the model toggles dark mode, and `dark:bg-slate-900` takes over', dark !== light && /^oklch\(0\.2/.test(dark), true);
  is('the toggle is the model\'s: the `dark` class is on the outermost element',
    await value(`document.querySelector('#root > .star > div').className`), 'dark');
  await shoot('tailwind-dark.png');
  await size(420, 900);
  await sleep(300);
  is('on a narrow screen the same grid is one column',
    (await style('.plans', 'gridTemplateColumns')).split(' ').length, 1);
  await shoot('tailwind-narrow.png');
}

// ---- Bootstrap --------------------------------------------------------------------------------------
console.log('Bootstrap (examples/WithBootstrap.sbmx)');
await size(1200, 800);
if (await open('/with-bootstrap.html',
  `getComputedStyle(document.querySelector('.btn-primary')).backgroundColor === 'rgb(13, 110, 253)'`,
  'Bootstrap loads from its CDN and styles the page (needs network)')) {
  is('`btn-primary` is Bootstrap\'s blue', await style('.btn-primary', 'backgroundColor'), 'rgb(13, 110, 253)');
  is('`col-md-7` sits beside `col-md-5` on a wide screen',
    await value(`(() => { const c = document.querySelectorAll('.row > div'); return c[0].getBoundingClientRect().top === c[1].getBoundingClientRect().top; })()`), true);
  is('the send button starts disabled, by the model', await value(`document.querySelector('.send').disabled`), true);
  await click(`document.querySelector('.email')`);
  await type('ada@');
  is('a half-typed address gets Bootstrap\'s `is-invalid`', await value(`document.querySelector('.email').className`), 'form-control email is-invalid');
  await type('example.com');
  is('typing is not overwritten, and the finished address is `is-valid`',
    await value(`document.querySelector('.email').value + ' ' + document.querySelector('.email').className`),
    'ada@example.com form-control email is-valid');
  // Bootstrap animates `border-color` over .15s, so a read straight after the class lands can catch it
  // halfway — `rgb(30, 133, 84)` on one run of ten. Wait for the colour it settles on.
  await until(`getComputedStyle(document.querySelector('.email')).borderColor === 'rgb(25, 135, 84)'`,
    '`is-valid` is Bootstrap\'s green border, once its transition settles');
  is('`is-valid` is Bootstrap\'s green border', await style('.email', 'borderColor'), 'rgb(25, 135, 84)');
  await click(`document.querySelector('.updates')`);
  is('the switch reaches the model', (await value(`document.querySelector('.summary').textContent`)).includes('with product updates'), true);
  await click(`document.querySelector('.send')`);
  is('the enabled button sends, and the model shows the alert', await value(`!!document.querySelector('.alert-success.sent')`), true);
  await shoot('bootstrap.png');
}

// ---- Shoelace ---------------------------------------------------------------------------------------
console.log('Shoelace (examples/WithShoelace.sbmx)');
await size(900, 800);
const inner = `document.querySelector('sl-input.name').shadowRoot.querySelector('input')`;
if (await open('/with-shoelace.html',
  `customElements.get('sl-input') && customElements.get('sl-dialog') && document.querySelector('sl-input.name').shadowRoot && document.querySelector('sl-input.name').shadowRoot.querySelector('input')`,
  'Shoelace loads from its CDN and defines its elements (needs network)')) {
  await sleep(500);
  await click(inner);
  await type('Ada Lovelace');
  is('typing into `sl-input` reaches the model through `on:sl-input`',
    await value(`document.querySelector('.summary').textContent`), 'Hello, Ada Lovelace — 0 of 5, no updates');
  await value(`(${inner}).setSelectionRange(3, 3)`);
  await type('XY');
  is('typing in the MIDDLE is not overwritten by the next paint',
    await value(`document.querySelector('sl-input.name').value`), 'AdaXY Lovelace');
  is('and the caret stays where the person put it', await value(`(${inner}).selectionStart`), 5);
  is('attributes Shoelace set on its own element survive the paint',
    await value(`document.querySelector('sl-input.name').hasAttribute('data-valid')`), true);
  // `size="medium"` is an attribute Shoelace REFLECTS from its own default. A reconciler that removes
  // every attribute the view did not write takes it away, and Lit then reads the removal as
  // `size = null` — the field loses its size class and nothing reports it.
  is('a reflected attribute is not removed, so the component keeps its own default (`size`)',
    await value(`document.querySelector('sl-input.name').getAttribute('size') + ' ' + document.querySelector('sl-input.name').size`),
    'medium medium');
  // **An attribute the COMPONENT set, which the view never wrote.** Opening `sl-details` puts `open` on
  // it; a reconciler that removes every attribute the new markup lacks closed it again on the next
  // keystroke anywhere on the page. That was v0.3.0's reconciler, measured here.
  await click(`document.querySelector('sl-details.about').shadowRoot.querySelector('summary, .details__header')`);
  await until(`document.querySelector('sl-details.about').open`, 'a click opens `sl-details`');
  await click(inner);
  await type('!');
  is('a paint does not close what the person opened: `sl-details` keeps its own `open`',
    await value(`document.querySelector('sl-details.about').hasAttribute('open')`), true);
  await on('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await on('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await sleep(150);
  await click(`document.querySelector('sl-rating.stars')`, 0.7, 0.5);
  is('a click on the fourth star reaches the model through `on:sl-change`',
    await value(`document.querySelector('sl-badge.count').textContent`), '4');
  await click(`document.querySelector('sl-switch.notify')`, 0.1, 0.5);
  is('the switch\'s `checked` arrives as true', (await value(`document.querySelector('.summary').textContent`)).endsWith('with updates'), true);
  await shoot('shoelace-form.png');
  await click(`document.querySelector('sl-button.save')`);
  await until(`document.querySelector('sl-dialog.saved').shadowRoot.querySelector('.dialog__panel') && getComputedStyle(document.querySelector('sl-dialog.saved').shadowRoot.querySelector('.dialog__panel')).opacity === '1'`,
    'the model opens the dialog with `open=`');
  is('the dialog shows what the model holds', await value(`document.querySelector('.dialog-text').textContent`),
    'Hello, AdaXY Lovelace — 4 of 5, with updates — save number 1');
  await shoot('shoelace-dialog.png');
  await click(`document.querySelector('sl-button.close')`);
  await until(`!document.querySelector('sl-dialog.saved').open`, 'Close takes `open` off, and Shoelace hides the dialog');
  await sleep(500);
  is('and `sl-after-hide` leaves the model closed', JSON.parse(await value(`document.querySelector('sl-dialog.saved').hasAttribute('open') ? '1' : '0'`)), 0);
  await click(`document.querySelector('sl-button.reset')`);
  is('Reset drives the components back: the field is empty', await value(`document.querySelector('sl-input.name').value`), '');
  is('the rating is back to nothing', await value(`String(document.querySelector('sl-rating.stars').value)`), '0');
  is('and the switch is off', await value(`document.querySelector('sl-switch.notify').checked`), false);
  await shoot('shoelace-reset.png');
}

if (proveIt) {
  console.log(failures
    ? `\ncontrol held: the v0.3.0 reconciler fights a web component (${failures} failure(s)), so this test can see it`
    : '\nCONTROL FAILED: the v0.3.0 reconciler passed, so this test cannot see what it exists for');
  finish(failures ? 0 : 1);
}
console.log(failures ? `\n${failures} failure(s)` : '\nTailwind, Bootstrap and Shoelace each run on a star app, driven by real input');
finish(failures ? 1 : 0);
