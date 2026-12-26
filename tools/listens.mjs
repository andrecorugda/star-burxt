// not-burxt: platform — instantiates the real wasm in a JS host and stands in for the DOM events a web component dispatches
// What a web component's events reach, against a real WebAssembly module: `examples/WithShoelace.sbmx`.
//
//     ./star-build examples/WithShoelace.sbmx shoelace /tmp/build
//     node tools/listens.mjs /tmp/build/shoelace.wasm
//     node tools/listens.mjs --prove-it /tmp/build/shoelace.wasm   # the v0.3.0 driver: must FAIL, exits 0 when it does
//
// **A web component names its own events**, so the driver cannot list them the way it lists the DOM's.
// It listens for exactly the names the page declares (`data-star-on`), and picks `value` in a documented
// order. Each half is asserted at the wire, as `tools/reaches.mjs` does: which names got a listener, in
// which phase, and what reached the model from an event carrying a `detail` and an element carrying its
// own `value` and `checked`. A test that only read the state back after a CLICK would pass on the v0.3.0
// driver, which installed no listener for `sl-input` at all and so dropped every keystroke in silence.
//
// **The control is the v0.3.0 driver**, read out of git at that tag: the same wasm, mounted by it, must
// fail here — or this test cannot see what it exists for.
import { readFileSync, writeFileSync, mkdtempSync } from 'fs';
import { execSync } from 'child_process';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import { fakeRoot, checker } from '../examples/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const wasmPath = process.argv.slice(2).find((a) => !a.startsWith('--')) || '/tmp/build/shoelace.wasm';
const proveIt = process.argv.includes('--prove-it');

let mount;
if (proveIt) {
  const old = mkdtempSync(join(tmpdir(), 'star-listens-'));
  writeFileSync(join(old, 'app.mjs'), execSync('git show v0.3.0:examples/app.js', { cwd: join(here, '..') }));
  ({ mount } = await import(join(old, 'app.mjs')));
} else {
  ({ mount } = await import('../examples/app.js'));
}

const { is, done } = checker();
let failures = 0;
const check = (what, got, want) => { if (String(got) !== String(want)) failures++; is(what, got, want); };

const root = fakeRoot();
const app = await mount({
  wasm: readFileSync(wasmPath), root, component: 'shoelace',
  initial: '{"name":"","notify":false,"rating":0,"open":false,"saves":0}',
});
const state = () => JSON.parse(app.state);

// The handler index and declared event of the element carrying `class`, read off the page the module
// painted — star's own markup, `data-star-h` then `data-star-on` then the written attributes.
const handlerOf = (cls) => {
  const m = String(app.html).match(new RegExp(`data-star-h="(\\d+)" data-star-on="([^"]+)"[^>]*class="${cls}"`));
  if (!m) throw new Error(`no handler on .${cls} in ${app.html}`);
  return { handler: Number(m[1]), on: m[2] };
};
const fire = (cls, kind, payload) => {
  const { handler, on } = handlerOf(cls);
  return root.fire(kind, handler, { on, ...payload });
};

// ---- the names: exactly the ones the page declares, captured --------------------------------------
const heard = root.listening;
check('`sl-input` is listened for, because the page declares it', heard['sl-input'], true);
check('`sl-change` is listened for, in the capture phase', heard['sl-change'], true);
check('`sl-after-hide` is listened for, so a non-bubbling event would be heard too', heard['sl-after-hide'], true);
check('`sl-show` is NOT listened for: nothing on the page declared it', 'sl-show' in heard, false);
check('the DOM\'s own `click` keeps its bubbling listener', heard['click'], false);
check('the event name reaches the page exactly as written',
  String(app.html).includes('data-star-on="sl-after-hide"'), true);

// ---- the discipline from 5b4270d: a handler fires only for the event it names --------------------
const name = handlerOf('name');
root.fire('sl-change', name.handler, { on: name.on, props: { value: 'wrong', checked: null } });
check('`sl-change` reaching an element that asked for `sl-input` runs nothing', state().name, '');

// ---- value, in its documented order ---------------------------------------------------------------
fire('name', 'sl-input', { props: { value: 'Ada', checked: null } });
check('4. the element\'s `value`: typing into `sl-input` reaches the model', state().name, 'Ada');
fire('stars', 'sl-change', { props: { value: 4, checked: null } });
check('a number value arrives as its JSON text, which `string_to_int` reads', state().rating, 4);
fire('stars', 'sl-change', { detail: { value: 3 }, props: { value: 5, checked: null } });
check('2. `event.detail.value` comes BEFORE the element\'s value (Ionic\'s shape)', state().rating, 3);
fire('notify', 'sl-change', { props: { value: 'on', checked: true } });
check('3. a boolean `checked` comes before `value`, so a switch says true and not "on"', state().notify, true);
fire('notify', 'sl-change', { detail: { checked: false, value: 'on' }, props: { value: 'on', checked: true } });
check('1. `event.detail.checked` comes first of all (Ionic\'s checkbox)', state().notify, false);
fire('stars', 'sl-change', { detail: 2, props: { value: undefined, checked: null } });
check('5. a bare `event.detail` is used when nothing else is there', state().rating, 2);

// ---- and the model driving the components back, through attributes -------------------------------
fire('stars', 'sl-change', { props: { value: 5, checked: null } });
check('`?pulse={{ … }}` is there when the condition holds', /class="count"[^>]* pulse=""/.test(app.html), true);
check('the rating reaches the page as an attribute', /class="stars"[^>]* value="5"/.test(app.html), true);
fire('save', 'click', {});
check('a click opens the dialog by putting `open` on it', /class="saved"[^>]* open=""/.test(app.html), true);
fire('saved', 'sl-after-hide', { props: { value: undefined, checked: null } });
check('`sl-after-hide` closes it in the model, and the attribute goes', /class="saved"[^>]* open=""/.test(app.html), false);
fire('reset', 'click', {});
check('Reset empties the field the person typed in', /class="name"[^>]* value=""/.test(app.html), true);
check('and `?pulse` is absent once its condition is false', /class="count"[^>]* pulse=""/.test(app.html), false);

if (proveIt) {
  console.log(failures
    ? `\ncontrol held: the v0.3.0 driver drops a web component's events (${failures} failure(s)), so this test can see the bug`
    : '\nCONTROL FAILED: the v0.3.0 driver passed, so this test cannot see what it exists for');
  process.exit(failures ? 0 : 1);
}
done('a web component\'s events reach the model, and the model reaches the component');
