// not-burxt: platform — stands in for a DOM so the driver can be exercised headless
// The three methods the driver touches, and nothing else.
//
// **Shared by every driver test, because two copies drifted.** `drive.mjs` was written before the
// driver called `preventDefault`, so its stub had no such method — and the change that added it was
// only ever re-run against `drive-feed.mjs`, which happened to have one. Locally both passed,
// because I never re-ran the older test after changing what the driver needed. CI ran both.
//
// A stub is a claim about what the thing under test requires. Two claims that disagree means one of
// them is wrong and neither says so.
// `fields` answers `querySelector` — the elements a command names by selector (`Focus`, `Select`,
// `Caret`). Absent, every selector finds nothing, which is what the older tests were written against.
export function fakeRoot({ fields = {} } = {}) {
  const kinds = {};
  const phases = {};
  return {
    innerHTML: '',
    addEventListener(kind, fn, capture = false) { (kinds[kind] ||= []).push(fn); phases[kind] = !!capture; },
    // Every event name a listener was installed for, and whether in the capture phase — what a web
    // component's `on:sl-change` is asserted against.
    get listening() { return { ...phases }; },
    querySelector: (sel) => fields[sel] ?? null,
    // How many event kinds the driver asked for — the number that must match star's wired list.
    get wired() { return Object.keys(kinds).length; },
    // An event on an element carrying `data-star-h`, and optionally a row key and a value.
    //
    // **`on` is what the DOCUMENT declared, and `kind` is what happened — they are not the same
    // question.** This faked them as one for as long as it existed, returning null for
    // `data-star-on`, so every test here agreed that an element responds to any event that reaches
    // it. That is what a real browser then did: `on:click` ran on `mouseover`. It defaults to `kind`
    // because a test firing the event an element asked for is the ordinary case; pass them
    // DIFFERENTLY to check that the wrong event is ignored.
    // `at`, `checked`, `scroll`, `deltaY`, `animationName` and `propertyName` exist because the
    // driver READS them, and pinning any of them to a constant deletes a branch from every test at
    // once. **`clientX: undefined` was hard-coded here**, which sent every pointer event down the
    // `=== undefined` arm of `valueOf` — so the coordinate channel had never once been exercised, and
    // `clientY` was not even supplied. Proved by breaking the subject: swapping x for y and removing
    // the rounding broke NOTHING across five test programs. The comment above this used to say
    // "everything the driver reads off an event", and it was wrong when it was written.
    //
    // `detail` and `props` are what a web component's event carries: `event.detail`, and the element's
    // own `value` and `checked`, which the driver reads in a documented order.
    //
    // `files`, `drop`, `attrs`, `pointerId` and `button` are what `on:file` and `on:track` read: the
    // picked files on the element, the dropped ones on the event, the element's `max-bytes`, and which
    // pointer and button. `prevented` counts `preventDefault`, because "claimed" is a claim about it.
    fire(kind, handler, { key = null, value = '', on = kind,
                          at = null, checked = false, scroll = 0, deltaY = 0,
                          animationName = '', propertyName = '', type = 'text',
                          files = null, drop = null, attrs = {}, pointerId = 1, button = 0,
                          detail = undefined, props = {} } = {}) {
      const el = {
        type, value, checked, scrollTop: scroll, files,
        captured: null,
        setPointerCapture(id) { this.captured = id; },
        getAttribute: (n) => (n === 'data-star-h' ? String(handler)
                           : n === 'data-star-on' ? on
                           : n === 'data-star-key' ? (key === null ? null : String(key))
                           : (attrs[n] ?? null)),
        closest: (sel) => (sel === '[data-star-key]' ? (key === null ? null : el) : el),
      };
      // A web component's own properties — `checked: null` for one that has none, since a custom
      // element is not an `<input>` and the driver asks whether `checked` is a boolean at all.
      Object.assign(el, props);
      const said = { prevented: 0, el };
      (kinds[kind] || []).forEach((fn) => fn({
        target: { closest: () => el },
        preventDefault() { said.prevented++; },
        dataTransfer: drop ? { files: drop } : undefined,
        pointerId, button,
        key: value,
        // A pointer event with no position is a real case — a keyboard-activated button — so `null`
        // still means "no coordinates". It is a CHOICE here rather than the only thing available.
        clientX: at ? at[0] : undefined,
        clientY: at ? at[1] : undefined,
        deltaY, animationName, propertyName,
        detail,
      }));
      return said;
    },
  };
}

export function checker() {
  let failures = 0;
  return {
    is(what, got, want) {
      const ok = String(got) === String(want);
      if (!ok) failures++;
      console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
      if (!ok) console.log(`       got  ${got}\n       want ${want}`);
    },
    done(said) {
      console.log(failures ? `\n${failures} failure(s)` : `\n${said}`);
      process.exit(failures ? 1 : 0);
    },
  };
}
