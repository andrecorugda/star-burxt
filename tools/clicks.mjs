// not-burxt: platform — drives a real Chrome through its DevTools pipe, because only the browser's own input pipeline produces the events a real click is made of
// A counter, clicked by a real mouse: it must read 1, then 2.
//
//     ./star-build examples/Tally.sbmx tally /tmp/build
//     node tools/clicks.mjs /tmp/build/tally.wasm               # must pass
//     node tools/clicks.mjs --prove-it /tmp/build/tally.wasm    # the v0.2.0 driver: must FAIL, exits 0 when it does
//
// **star v0.2.0 counted 0 → 11 → 17 on real clicks**, and every test it had used a synthetic one. A real
// click is about ten events — `pointerover`, `pointerenter`, `mouseover`, `pointermove`, `pointerdown`,
// `mousedown`, `focus`, `pointerup`, `mouseup`, `click` — and the v0.2.0 driver ran a handler for every
// event that reached its element, because it found the handler from `data-star-h` alone. `element.click()`
// and `dispatchEvent(new MouseEvent('click'))` send ONE of those ten, so they read 1 and certify the bug.
// `5b4270d` fixed it (the event travels with the index as `data-star-on`); this is the test that would
// have caught it, and it is why the clicks here go through `Input.dispatchMouseEvent` — the browser's
// input pipeline, the same call Playwright's `page.mouse` makes — and never through the DOM.
//
// **No dependency.** Chrome speaks its DevTools protocol over a pipe on file descriptors 3 and 4,
// NUL-separated JSON, so node's own `child_process` is the whole client. The page is served by node's own
// `http`, because a module cannot be fetched from `file://`.
//
// **The control is the v0.2.0 driver itself**, read out of git at that tag and served in place of
// `examples/app.js`. The SAME wasm, generated today and carrying `data-star-on`, mounted by the old
// driver, must miscount — if it does not, this test cannot see the bug it exists for.
import { spawn, execSync } from 'child_process';
import { createServer } from 'http';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { homedir } from 'os';

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, '..', 'examples');
const wasmPath = process.argv.slice(2).find((a) => !a.startsWith('--')) || '/tmp/build/tally.wasm';
const proveIt = process.argv.includes('--prove-it');

const driver = proveIt
  ? execSync('git show v0.2.0:examples/app.js', { cwd: join(here, '..') }).toString()
  : readFileSync(join(examples, 'app.js'), 'utf8');

const files = {
  '/': ['text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="/theme.css"></head><body><div id="root"></div>
<script type="module">
import { mount } from '/app.js';
import { reconcile } from '/reconcile.js';
await mount({ wasm: '/tally.wasm', root: document.getElementById('root'), component: 'tally', reconcile });
document.body.dataset.mounted = 'yes';
</script></body></html>`],
  '/app.js': ['text/javascript', driver],
  '/reconcile.js': ['text/javascript', readFileSync(join(examples, 'reconcile.js'))],
  '/theme.css': ['text/css', readFileSync(join(examples, 'theme.css'))],
  '/tally.wasm': ['application/wasm', readFileSync(wasmPath)],
};
const server = createServer((req, res) => {
  const hit = files[req.url.split('?')[0]];
  if (!hit) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': hit[0] });
  res.end(hit[1]);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

// Chrome: `CHROME` if set, then what is on PATH, then the newest one Puppeteer or Playwright fetched.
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

const chrome = spawn(findChrome(), [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--no-sandbox', `--user-data-dir=/tmp/star-clicks-${process.pid}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

// ---- the protocol: NUL-terminated JSON each way ---------------------------------------------------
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

const finish = (code) => { try { chrome.kill('SIGKILL'); } catch {} server.close(); process.exit(code); };
setTimeout(() => { console.log('  FAIL timed out'); finish(1); }, 60000).unref();

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const on = (method, params) => send(method, params, sessionId);
const value = async (expr) => (await on('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await on('Page.navigate', { url });
for (let i = 0; i < 100 && (await value('document.body && document.body.dataset.mounted')) !== 'yes'; i++) await sleep(50);

// Where a button is, in viewport pixels, for the mouse to go to.
const centre = async (selector) => value(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const mouse = (type, { x, y }, extra = {}) => on('Input.dispatchMouseEvent', { type, x, y, ...extra });
const click = async (selector) => {
  const at = await centre(selector);
  await mouse('mouseMoved', { x: at.x - 30, y: at.y + 40 });
  await mouse('mouseMoved', at);
  await mouse('mousePressed', at, { button: 'left', buttons: 1, clickCount: 1 });
  await mouse('mouseReleased', at, { button: 'left', buttons: 0, clickCount: 1 });
  await sleep(100);
};
const shown = () => value(`document.querySelector('.count').textContent.trim()`);

let failures = 0;
const is = (what, got, want) => {
  const ok = String(got) === String(want);
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `\n       got  ${got}\n       want ${want}`}`);
};

is('the counter starts at 0', await shown(), '0');
await click('.more');
is('ONE real click counts ONE', await shown(), '1');
await click('.more');
is('a second real click counts TWO', await shown(), '2');

// The other way the old driver fired: no click at all. The pointer crossing a button is a
// `pointerover`, a `mouseover`, a `pointerenter` and moves — none of which is the `click` it asked for.
const more = await centre('.more');
for (let i = 0; i < 6; i++) {
  await mouse('mouseMoved', { x: more.x + (i % 2 ? 60 : 0), y: more.y + (i % 2 ? 60 : 0) });
}
await sleep(100);
is('the pointer crossing the button, with no click, counts nothing', await shown(), '2');
await click('.reset');
is('a real click on `reset` resets', await shown(), '0');

if (proveIt) {
  console.log(failures
    ? `\ncontrol held: the v0.2.0 driver miscounts real clicks (${failures} failure(s)), so this test can see the bug`
    : '\nCONTROL FAILED: the v0.2.0 driver counted correctly, so this test cannot see what it exists for');
  finish(failures ? 0 : 1);
}
console.log(failures ? `\n${failures} failure(s)` : '\na real mouse counts 1, then 2');
finish(failures ? 1 : 0);
