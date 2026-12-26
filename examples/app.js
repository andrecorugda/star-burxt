// not-burxt: platform — the browser driver: a wasm module cannot supply its own imports and a page has no entry point that is not JavaScript
// star-burxt's driver: the part JavaScript has to do, and nothing else.
//
// **This file holds no application logic.** Copy it once per project and leave it alone.
//
// ---- why the state crosses the boundary as text ----------------------------------------------
//
// Nothing in Burxt holds state between two calls. A function sees its arguments and nothing else —
// which is what makes `pure` mean anything, and what lets `burxt effects` say what a component can
// reach. So the model cannot live in the module between events: the host holds it, hands it in, and
// takes the next one back.
//
// It crosses as JSON because that is what a component can write with `to_text` and read with
// `from_text`. When the language grows a value the host can hold opaquely, this file loses the two
// codec calls and nothing else changes.
//
// ---- the two directions are not symmetric, and that is the region model ----------------------
//
// OUT is a host call: `host_mount(html)` and `host_state(text)`. A String built inside a region
// cannot outlive the block, so the host takes the bytes before the region closes. A return value
// would be a pointer into freed memory.
//
// IN is an allocation: `burxt.alloc` gives us room inside the module's own heap and we write the
// bytes there. Writing anywhere else would be guessing at a layout the compiler owns.

// ---- a Burxt String, exactly ------------------------------------------------------------------
//
// Eight bytes of length, then the bytes, then a NUL. The length is BEFORE the pointer, which is why
// `host_mount` reads `p - 8` rather than scanning for the terminator — a rendered page may contain
// a NUL in an attribute and scanning would truncate it.
//
// The host owns `malloc`, so the host owns where a string goes. Writing anywhere else would be
// guessing at a layout the compiler decides.

const STACK_SIZE = 1048576;

// `headers` and `credentials` are the PAGE's, for the same reason the token is: a component that
// knew about either would carry the transport in its state. `credentials` defaults to the browser's
// own `same-origin`, which is what carries a session cookie to the app that served the page —
// `"include"` is for a front end on a different origin from its API, as Sanctum's SPA mode is.
export async function mount({ wasm, root, initial = "{}", component = "app", reconcile,
                              headers, credentials = "same-origin" }) {
  let state = initial;
  let mem = null;
  let brk = 0;
  let mounts = 0;

  const u8 = () => new Uint8Array(mem.buffer);
  const dv = () => new DataView(mem.buffer);

  const cstr = (p) => {
    const b = u8();
    let e = p;
    while (b[e] !== 0) e++;
    return new TextDecoder().decode(b.subarray(p, e));
  };

  const malloc = (n) => {
    n = Number(n);
    if (!brk) brk = mem.buffer.byteLength;
    const need = brk + n;
    if (need > mem.buffer.byteLength) {
      try { mem.grow(Math.ceil((need - mem.buffer.byteLength) / 65536)); } catch { return 0; }
    }
    const p = brk;
    brk = (brk + n + 15) & ~15;
    return p;
  };

  // ---- getting a String INTO the module -------------------------------------------------------
  //
  // **Allocated by the MODULE, not by the host.** A JS bump allocator handing out addresses in the
  // same linear memory the module's arena is growing collides with it — measured: the first frame
  // rendered and the second exited 70. `burxt.alloc` knows where its arena is; the host does not.
  //
  // **And allocated ONCE PER SLOT, not once per frame.** The arena has no `free`, and a region only
  // reclaims what was allocated inside it — the host's strings are allocated before `_frame` opens
  // one, so they sit below the mark and are never given back. Three small strings per click
  // exhausted the region in two frames. Measured, not feared.
  //
  // So each argument gets a buffer that is reused, grown only when a longer string arrives. A
  // Burxt String is length-prefixed, so rewriting one is writing a new length and new bytes.
  let alloc = null;
  const slots = new Map();
  const write = (slot, text) => {
    const bytes = new TextEncoder().encode(text);
    const need = 8 + bytes.length + 1;
    let held = slots.get(slot);
    if (!held || held.size < need) {
      // Grown with room to spare, so a state that creeps upward does not allocate every frame.
      const size = Math.max(need * 2, 4096);
      held = { base: Number(alloc(BigInt(size))), size };
      slots.set(slot, held);
    }
    dv().setBigUint64(held.base, BigInt(bytes.length), true);
    u8().set(bytes, held.base + 8);
    u8()[held.base + 8 + bytes.length] = 0;
    return held.base + 8;
  };

  const read = (p) => {
    const len = Number(dv().getBigUint64(p - 8, true));
    return new TextDecoder().decode(u8().subarray(p, p + len));
  };

  // `snprintf` is reached from Decimal formatting, so a page that shows money needs it.
  const format = (f, va) => {
    const d = dv();
    let a = va, s = "";
    for (let i = 0; i < f.length; i++) {
      if (f[i] !== "%") { s += f[i]; continue; }
      i++;
      let flags = ""; while ("-+ #0".includes(f[i])) flags += f[i++];
      let width = ""; while (f[i] >= "0" && f[i] <= "9") width += f[i++];
      let length = ""; while ("hlLzjt".includes(f[i])) length += f[i++];
      const c = f[i];
      if (c === "%") { s += "%"; continue; }
      let text;
      if (c === "s") { text = cstr(d.getUint32(a, true)); a += 4; }
      else {
        let v;
        if (length.includes("l") || length.includes("z")) {
          a = (a + 7) & ~7;
          v = c === "u" ? d.getBigUint64(a, true) : d.getBigInt64(a, true);
          a += 8;
        } else {
          v = c === "u" ? BigInt(d.getUint32(a, true)) : BigInt(d.getInt32(a, true));
          a += 4;
        }
        text = v.toString();
      }
      const n = width ? parseInt(width, 10) : 0;
      if (text.length < n) {
        if (flags.includes("0") && c !== "s") {
          const neg = text.startsWith("-"), body = neg ? text.slice(1) : text;
          text = (neg ? "-" : "") + body.padStart(n - (neg ? 1 : 0), "0");
        } else text = text.padStart(n, " ");
      }
      s += text;
    }
    return s;
  };

  let html = "";
  // Commands are collected during a frame and performed after it. The module is inside its region
  // when it asks, and a synchronous reply would re-enter a module mid-render.
  const pending = [];

  const env = {
    malloc,
    memcpy: (d, s, n) => { u8().copyWithin(d, s, s + Number(n)); return d; },
    snprintf: (buf, n, fmt, va) => {
      n = Number(n);
      const b = new TextEncoder().encode(format(cstr(fmt), va));
      const k = Math.min(b.length, n - 1);
      u8().set(b.subarray(0, k), buf);
      u8()[buf + k] = 0;
      return b.length;
    },
    getrlimit: (_r, p) => {
      dv().setBigUint64(p, BigInt(STACK_SIZE), true);
      dv().setBigUint64(p + 8, BigInt(STACK_SIZE), true);
      return 0;
    },
    // The page. Called from INSIDE the frame region, because a String built there cannot outlive
    // the block — a return value would be a pointer into freed memory.
    host_mount: (p) => { html = read(p); mounts++; return 0; },
    // The next state. Kept here because the module cannot keep it.
    host_state: (p) => { state = read(p); return 0; },
    // A command, performed after the frame — never during. The module is mid-region when it says
    // this, and a reply that arrived synchronously would re-enter it.
    host_command: (p) => { pending.push(read(p)); return 0; },
    // A subscription the component wants for this state. Collected, then diffed against what is
    // already running once the frame is over.
    host_watch: (p) => {
      const spec = read(p).split("\t");
      asked.set(Number(spec[1] || 0), [spec[0], ...spec.slice(2)]);
      return 0;
    },
    exit: (c) => { throw new Error("burxt exit " + c); },
    fwrite: () => 0, fprintf: () => 0, stderr: 0,
    // **128-bit multiply, implemented rather than stubbed.** Clang emits a call to this for any
    // `Int` multiplication whose overflow has to be detected exactly — which is most of them in a
    // language that traps rather than wraps. A stub returning 0 does not fail loudly: it produces
    // wrong products, and the overflow check then fires on a correct program. That is exactly how
    // this was found — a component that round-tripped perfectly under `burxt run` exited 70 in the
    // browser on its second frame.
    //
    // The result is 128 bits, so it comes back through a pointer the caller supplies.
    __multi3: (ret, alo, ahi, blo, bhi) => {
      const a = BigInt.asIntN(128, (BigInt.asUintN(64, ahi) << 64n) | BigInt.asUintN(64, alo));
      const b = BigInt.asIntN(128, (BigInt.asUintN(64, bhi) << 64n) | BigInt.asUintN(64, blo));
      const r = BigInt.asUintN(128, a * b);
      dv().setBigUint64(ret, r & 0xffffffffffffffffn, true);
      dv().setBigUint64(ret + 8, r >> 64n, true);
      return 0;
    },
  };

  // A URL, an ArrayBuffer, or the bytes themselves.
  //
  // **The typed-array case is not convenience.** `readFileSync(path).buffer` looks like the right
  // way to hand a file to WebAssembly and is wrong: Node serves small files out of a shared pool, so
  // that ArrayBuffer starts at some other file's bytes and the module is rejected for a bad magic
  // word. Accepting the view — which knows its own offset and length — is what makes the obvious
  // call site correct.
  const bytes = wasm instanceof ArrayBuffer ? wasm
    : ArrayBuffer.isView(wasm) ? wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength)
    : await (await fetch(wasm)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, { env });
  mem = instance.exports.memory;
  alloc = instance.exports["burxt.alloc"];
  if (!alloc) {
    throw new Error("link with --export='burxt.alloc' — the host allocates strings through the "
      + "module's own allocator, because a host-side one collides with its arena");
  }

  const first = instance.exports[`bx.${component}_first`];
  const frame = instance.exports[`bx.${component}_frame`];
  if (!first || !frame) {
    throw new Error(
      `\`${component}\` does not carry its own state. Add \`to_text\` and \`from_text\` to its ` +
      `\`===bx\` section — nothing in Burxt holds state between two calls, so the host has to.`);
  }

  // The event names a listener is installed for, so each is installed once.
  const heard = new Set();

  const paint = () => {
    // **Reconciled, not replaced.** `root.innerHTML = html` rebuilds every node, so an input loses
    // its focus and caret on the first keystroke — which makes a form unusable, and makes `on:input`
    // pointless even once it is delivered. Patching keeps node identity, and therefore keeps the
    // cursor where the person put it.
    if (reconcile) reconcile(root, html);
    else root.innerHTML = html;
    listenDeclared();
  };

  // **A web component's events, listened for by NAME, and only the names the page declares.** star
  // accepts any event a custom element fires (`on:sl-change`, `on:ionChange`, `on:opened`), so this
  // driver cannot list them in advance the way it lists the DOM's. It reads them off the page it was
  // just handed: every `data-star-on="…"` in the markup is an event some element asked for, and a
  // listener is installed for each name the first time it appears — on the root, in the CAPTURE phase,
  // so an event that does not bubble (Material's `opened`) is heard as well as one that does. The
  // markup is star's own output and the name's spelling is closed (letters, digits, `-`, `_`, `:`,
  // `.`), so reading it is reading what the generator wrote, not parsing HTML.
  //
  // An event dispatched with `composed: false` inside a component's shadow root never reaches the
  // light DOM at all, so no listener out here can hear it. Every library measured fires its public
  // events composed.
  function listenDeclared() {
    const seen = /data-star-on="([A-Za-z][A-Za-z0-9_:.\-]*)"/g;
    let m;
    while ((m = seen.exec(html)) !== null) {
      // The DOM's own names are installed once, below, in the phase each needs; `track` and `file`
      // are star's, made of DOM events rather than being one.
      if (heard.has(m[1]) || WIRED.includes(m[1]) || m[1] === "track" || m[1] === "file") continue;
      listen(m[1], true);
    }
  }

  // ---- what an event's VALUE is ----------------------------------------------------------------
  //
  // A handler is an index and a message; the event's payload arrives as one text channel, the way
  // the row key does, because the DOM boundary is text. What "the value" means depends on the
  // event, and the mapping is here rather than in the component so a document never has to know
  // about `event.target`.
  const valueOf = (kind, ev, el) => {
    switch (kind) {
      case "input": case "change":
        return el.type === "checkbox" ? String(!!el.checked) : String(el.value ?? "");
      case "focus": case "blur": case "focusin": case "focusout":
        return String(el.value ?? "");
      case "keydown": case "keyup":
        return String(ev.key ?? "");
      case "pointerdown": case "pointerup": case "pointermove":
      case "mousedown": case "mouseup": case "mouseover": case "mouseout":
      case "mouseenter": case "mouseleave": case "click": case "dblclick": case "contextmenu":
        return ev.clientX === undefined ? "" : `${Math.round(ev.clientX)},${Math.round(ev.clientY)}`;
      case "wheel":
        return String(Math.round(ev.deltaY ?? 0));
      case "scroll":
        return String(Math.round(el.scrollTop ?? 0));
      case "animationend": case "animationstart": case "animationiteration":
        return String(ev.animationName ?? "");
      case "transitionend": case "transitionstart":
        return String(ev.propertyName ?? "");
      default:
        return customValue(ev, el);
    }
  };

  // **What a custom element's event gives the handler as `value`, in this order** — the first that
  // is there wins:
  //
  //   1. `event.detail.checked`, when it is a boolean          Ionic's checkbox and toggle
  //   2. `event.detail.value`, when it is there                Ionic's inputs, selects and ranges
  //   3. the element's `checked`, when it is a boolean          Shoelace's and Material's switches
  //   4. the element's `value`, when it is there                Shoelace's and Material's fields
  //   5. `event.detail` itself, when it is text, a number or a boolean
  //   6. nothing: the empty String                              `sl-show`, `opened`, a button's click
  //
  // A value that is not text — a number, a boolean, an array from a multiple select, Ionic's
  // `{ lower, upper }` range — arrives as JSON text (`4`, `true`, `["a","b"]`), which `from_text`-style
  // parsing reads. The ELEMENT is the one carrying the `on:`, which is the target as the light DOM sees
  // it: an event from inside a shadow root is retargeted to its host.
  const customValue = (ev, el) => {
    const text = (v) => (typeof v === "string" ? v : JSON.stringify(v) ?? "");
    const detail = ev.detail;
    const holds = detail !== null && typeof detail === "object";
    if (holds && typeof detail.checked === "boolean") return String(detail.checked);
    if (holds && detail.value !== undefined && detail.value !== null) return text(detail.value);
    if (el && typeof el.checked === "boolean") return String(el.checked);
    if (el && el.value !== undefined && el.value !== null) return text(el.value);
    if (typeof detail === "string" || typeof detail === "number" || typeof detail === "boolean") {
      return String(detail);
    }
    return "";
  };

  // **Every event star accepts, and no others.** `star_event_is_wired` refuses an `on:` this driver
  // does not deliver, so a handler that never runs is impossible — and the suite generates every
  // name in this list to keep the two from drifting apart.
  const WIRED = [
    "click", "dblclick", "contextmenu",
    "pointerdown", "pointerup", "pointermove", "pointerenter", "pointerleave",
    "mousedown", "mouseup", "mouseenter", "mouseleave", "mouseover", "mouseout",
    "keydown", "keyup",
    "input", "change", "submit", "reset", "focus", "blur", "focusin", "focusout",
    "dragstart", "dragover", "dragleave", "drop", "dragend",
    "touchstart", "touchmove", "touchend",
    "wheel", "scroll",
    "animationend", "animationstart", "animationiteration",
    "transitionend", "transitionstart",
  ];

  // Events that do not bubble, so a delegated listener on the root never sees them. `capture` does
  // see them, which is why these are registered that way rather than left quietly broken.
  const CAPTURED = new Set([
    "focus", "blur", "mouseenter", "mouseleave", "pointerenter", "pointerleave", "scroll",
  ]);

  // The default a browser would take, which is wrong once the page is an app: a form would reload
  // it, a dropped file would be opened, a context menu would appear over your own.
  const PREVENT = new Set(["submit", "reset", "drop", "dragover", "contextmenu"]);

  // The DOM events `on:track` is made of.
  const TRACKED = new Set(["pointerdown", "pointermove", "pointerup", "pointercancel"]);

  // **What a server needs in order to understand a request, and none of it is the component's
  // business.** A `send` used to go out as `text/plain` with no token, which fails three ways against
  // a normal backend and only one of them is loud. Measured against a real Laravel app: no
  // `X-CSRF-TOKEN` is 419 on any `web` route; `text/plain` means `$request->input('label')` is EMPTY
  // with nothing reported anywhere, because the framework never parses a body it was not told about;
  // and `Accept: */*` turns a validation failure into a 302 carrying HTML instead of 422 carrying the
  // fields. The middle one is why this is tested rather than noted — a silent empty body looks like
  // the user typed nothing, and the place you would go looking is the component.
  //
  // **The token is read from the PAGE, and every framework hides it somewhere different.** That is the
  // whole reason this lives in the driver: a CSRF token belongs to the session, so a component
  // receiving one would carry a field about the transport in its own state, and every component would
  // have that field. The page is where framework knowledge already lives — it is a Blade, ERB or
  // Django template — so the page is where this looks.
  //
  //   `<meta name="csrf-token">`   →  `X-CSRF-TOKEN`    Laravel (web), Rails
  //   cookie `XSRF-TOKEN`          →  `X-XSRF-TOKEN`    Laravel Sanctum, Spring, the axios convention
  //   cookie `csrftoken`           →  `X-CSRFToken`     Django
  //
  // Anything else — ASP.NET's `RequestVerificationToken`, a bearer token, a tenant id — is passed to
  // `mount({ headers })` by the page and merged over these. An escape hatch at the page rather than a
  // new word in the component's vocabulary, because it is not the component that knows.
  const cookie = (name) => {
    if (typeof document === "undefined" || typeof document.cookie !== "string") return "";
    for (const part of document.cookie.split(";")) {
      const at = part.indexOf("=");
      if (at > 0 && part.slice(0, at).trim() === name) {
        return decodeURIComponent(part.slice(at + 1).trim());
      }
    }
    return "";
  };

  const metaToken = () => {
    const el = typeof document !== "undefined" && document.querySelector
      ? document.querySelector('meta[name="csrf-token"]') : null;
    return el && el.getAttribute ? (el.getAttribute("content") || "") : "";
  };

  // What axios sends by default, and it is the value rather than a preference: `application/json`
  // first makes Laravel's `wantsJson()` true, and `*/*` present makes `acceptsAnyContentType()` true,
  // so an error arrives as data both ways — while a plain-text reply is still not refused.
  const ACCEPT = "application/json, text/plain, */*";

  // `unsafe` is whether the method changes something, which is what a CSRF token guards — so a
  // DELETE with no body carries the token too. Laravel answers a tokenless DELETE with 419 exactly as
  // it answers a tokenless POST. `type` is the body's content type, or nothing when there is none.
  const requestHeaders = (withBody, unsafe = withBody, type = "application/json") => {
    const h = { "accept": ACCEPT, "x-requested-with": "XMLHttpRequest" };
    if (withBody) h["content-type"] = type;
    if (unsafe) {
      const meta = metaToken();
      const xsrf = cookie("XSRF-TOKEN");
      const django = cookie("csrftoken");
      if (meta) h["x-csrf-token"] = meta;
      if (xsrf) h["x-xsrf-token"] = xsrf;
      if (django) h["x-csrftoken"] = django;
    }
    return { ...h, ...(headers || {}) };
  };

  // ---- offsets: the module counts bytes and the DOM counts UTF-16 ------------------------------
  //
  // A Burxt String is UTF-8 and `len`, `substring` and `byte_at` count its BYTES; `selectionStart`
  // counts UTF-16 code units. They agree on ASCII and nowhere else, so a component that put the caret
  // at byte 12 of `héllo…` would land it one place late, and every accent before it would add one.
  // Converted here, in both directions, because only this side holds the field's text.
  const encoder = new TextEncoder();
  const bytesBefore = (text, units) => encoder.encode(text.slice(0, units)).length;
  const unitsAt = (text, bytes) => {
    let b = 0, u = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      const n = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      if (b + n > bytes) break;
      b += n; u += ch.length;
    }
    return u;
  };
  const selectionOf = (el) => {
    const text = String(el.value ?? "");
    return bytesBefore(text, el.selectionStart) + "\t" + bytesBefore(text, el.selectionEnd);
  };

  // ---- key specs: `Mod+s`, `Shift+Tab`, `Escape` ------------------------------------------------
  //
  // The grammar star checks at compile time (`star_key_spec_trouble` in star.bx): modifiers joined by
  // `+`, then one key. A modifier the spec does not name must be UP — so `Tab` is not `Shift+Tab` and
  // `s` is not `Mod+s` — except Shift under a printable character, which is how `?` is typed at all.
  // `Mod` is Cmd on a Mac and Ctrl everywhere else, which is the one thing a component cannot know.
  const MAC = typeof navigator !== "undefined"
    && /Mac|iPhone|iPad/.test(String(navigator.platform || navigator.userAgent || ""));
  const NAMED = { Space: " ", Plus: "+" };
  const keyMatches = (spec, ev) => {
    const parts = String(spec).split("+");
    const key = NAMED[parts[parts.length - 1]] ?? parts[parts.length - 1];
    const want = { ctrl: false, alt: false, shift: false, meta: false };
    for (const m of parts.slice(0, -1)) {
      if (m === "Mod") want[MAC ? "meta" : "ctrl"] = true;
      else if (m === "Ctrl") want.ctrl = true;
      else if (m === "Alt") want.alt = true;
      else if (m === "Shift") want.shift = true;
      else if (m === "Meta") want.meta = true;
      else return false;
    }
    const printable = key.length === 1;
    const got = String(ev.key ?? "");
    // A letter matches either case, and also by its physical key — Option on a Mac turns `s` into
    // `ß`, so `Alt+s` would otherwise be unreachable there.
    const same = printable
      ? got.toLowerCase() === key.toLowerCase()
        || (/^[a-z0-9]$/i.test(key) && (ev.code === "Key" + key.toUpperCase() || ev.code === "Digit" + key))
      : got === key;
    if (!same) return false;
    if (!!ev.ctrlKey !== want.ctrl || !!ev.altKey !== want.alt || !!ev.metaKey !== want.meta) return false;
    if (want.shift ? !ev.shiftKey : (ev.shiftKey && !printable)) return false;
    return true;
  };

  // ---- files: read where they arrive, kept for `upload` ----------------------------------------
  //
  // A file is read ONCE, here, and its bytes go to the handler as base64. It is also kept under a
  // number, so `StarCmd.Upload` can send the file itself rather than the module handing 2.8 MB of
  // base64 back across the boundary to be decoded again.
  const files = new Map();
  let fileCount = 0;
  const base64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let out = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(out);
  };
  // One delivery per file, in order. A file over the element's `max-bytes` is REFUSED rather than
  // read: it still arrives, with id 0 and no bytes, so the component can say why nothing happened.
  const clean = (text) => String(text ?? "").replace(/[\t\r\n]/g, " ");
  const deliverFiles = async (list, el, handler, key) => {
    const most = Number(el.getAttribute("data-star-max-bytes") || 0);
    for (const file of Array.from(list || [])) {
      const head = `${clean(file.name)}\t${clean(file.type)}\t${file.size}`;
      if (!(file.size <= most)) { fire(handler, key, `0\t${head}\ttoo-large\t`); continue; }
      let bytes;
      try { bytes = base64(await file.arrayBuffer()); }
      catch { fire(handler, key, `0\t${head}\tunreadable\t`); continue; }
      const id = ++fileCount;
      files.set(id, file);
      fire(handler, key, `${id}\t${head}\tread\t${bytes}`);
    }
  };

  // ---- tracking: one drag, delivered as down, every move, and up --------------------------------
  //
  // **`on:track` exists because one `on:` per element made a drag unwritable.** A splitter needs
  // `pointerdown`, `pointermove` and `pointerup` on the same element, and the head holds one binding.
  // So star has one event for the whole gesture: `down,x,y`, then `move,x,y`, then `up,x,y`. The
  // pointer is CAPTURED on down, so the moves keep arriving when it leaves a six-pixel splitter, and
  // moves are coalesced to one per animation frame — a frame per `pointermove` would re-render a page
  // faster than the screen can show it.
  let tracking = null;
  const at = (ev) => `${Math.round(ev.clientX ?? 0)},${Math.round(ev.clientY ?? 0)}`;
  const later = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f) => f();
  const track = (kind, ev, el, handler, key) => {
    if (kind === "pointerdown") {
      if (ev.button !== undefined && ev.button !== 0) return;
      ev.preventDefault();
      try { if (el.setPointerCapture) el.setPointerCapture(ev.pointerId); } catch {}
      tracking = { id: ev.pointerId, handler, key, moved: null };
      fire(handler, key, "down," + at(ev));
      return;
    }
    if (!tracking || ev.pointerId !== tracking.id) return;
    if (kind === "pointermove") {
      const first = tracking.moved === null;
      tracking.moved = at(ev);
      if (first) {
        const held = tracking;
        later(() => {
          if (tracking !== held || held.moved === null) return;
          const where = held.moved;
          held.moved = null;
          fire(held.handler, held.key, "move," + where);
        });
      }
      return;
    }
    const done = tracking;
    tracking = null;
    fire(done.handler, done.key, "up," + at(ev));
  };

  // ---- commands: what the component asked the driver to go and do ------------------------------
  //
  // A command arrives as one tab-separated line, encoded by the component in Burxt — so the encoding
  // lives with the types it encodes rather than in this file, where it could disagree with them.
  //
  // Whatever comes back goes to `_arrived` with **the tag the author chose**. This driver never
  // invents a number: a reply cannot become a message any other way, and handler indices are
  // assigned by the generator and move when somebody adds a button.
  const arrived = instance.exports[`bx.${component}_arrived`];
  const watch = instance.exports[`bx.${component}_watch`];
  const inFlight = new Map();

  // **A reply settles the subscriptions, exactly as an event does.** This did not, and neither did
  // the module's `_arrived` — so nothing that changed the state through a subscription could change
  // which subscriptions were running. A game whose `watch` stops asking for its tick when the player
  // dies kept ticking for ever, because the death arrived ON the tick.
  //
  // `asked` is emptied first and refilled by the module's `host_watch` calls, so what survives is
  // what this state asks for. A component with no `watch` export fills nothing and has started
  // nothing, which is why an empty map is safe rather than a mass cancellation.
  const deliver = (tag, text) => {
    if (!arrived) return;
    asked = new Map();
    arrived(BigInt(tag), write("reply", String(text)), write("state", state));
    paint();
    settleWatches();
    while (pending.length) perform(pending.shift());
  };

  // **The last field takes every tab after it.** A command is split on tabs, so a body, a stored
  // text or copied code holding one was cut at its first tab — `send` and `store` did that for as
  // long as they existed, and nobody sends a tab in JSON. `copy` of indented code is what found it.
  const tail = (rest, i) => rest.slice(i).join("\t");

  // A request whose reply arrives under the author's tag. A failed one is still an ANSWER, delivered
  // with an empty body: a component left in `loading` with nothing ever arriving is the worst state a
  // page can be stuck in.
  const request = (tag, url, options) => {
    const ctrl = new AbortController();
    inFlight.set(tag, ctrl);
    fetch(url, { ...options, credentials, signal: ctrl.signal })
      .then((r) => r.text())
      .then((body) => { inFlight.delete(tag); deliver(tag, body); })
      .catch(() => { inFlight.delete(tag); deliver(tag, ""); });
  };

  const perform = (line) => {
    const [kind, tagText, ...rest] = line.split("\t");
    const tag = Number(tagText || 0);
    switch (kind) {
      case "fetch": {
        const ctrl = new AbortController();
        inFlight.set(tag, ctrl);
        fetch(rest[0], { headers: requestHeaders(false), credentials, signal: ctrl.signal })
          .then((r) => r.text())
          .then((body) => { inFlight.delete(tag); deliver(tag, body); })
          // A failed fetch is still an ANSWER, delivered with an empty body. Swallowing it would
          // leave a component in `loading` with nothing ever arriving, which is the worst state a
          // page can be stuck in.
          .catch(() => { inFlight.delete(tag); deliver(tag, ""); });
        break;
      }
      case "send":
        request(tag, rest[0], { method: "POST", body: tail(rest, 1), headers: requestHeaders(true) });
        break;
      // Any method. The method arrives as the WORD star's `StarMethod` encoded, so a component cannot
      // ask for one this list does not hold — the enum is closed and the compiler holds it.
      case "request": {
        const method = rest[0];
        const body = tail(rest, 2);
        const unsafe = method !== "GET";
        request(tag, rest[1], body.length && method !== "GET"
          ? { method, body, headers: requestHeaders(true, true) }
          : { method, headers: requestHeaders(false, unsafe) });
        break;
      }
      // A file `on:file` read, sent as itself: raw bytes, its own content type. The component names it
      // by id, so a picture does not have to cross into the module and back out to be uploaded.
      case "upload": {
        const file = files.get(Number(rest[2]));
        if (!file) { deliver(tag, ""); break; }
        request(tag, rest[1], { method: rest[0], body: file,
          headers: requestHeaders(true, true, file.type || "application/octet-stream") });
        break;
      }
      case "select": {
        const el = root.querySelector ? root.querySelector(rest[0]) : null;
        if (el && typeof el.setSelectionRange === "function") {
          const text = String(el.value ?? "");
          if (el.focus) el.focus();
          try { el.setSelectionRange(unitsAt(text, Number(rest[1])), unitsAt(text, Number(rest[2]))); }
          catch {}
        }
        break;
      }
      case "caret": {
        const el = root.querySelector ? root.querySelector(rest[0]) : null;
        deliver(tag, el && typeof el.selectionStart === "number" ? selectionOf(el) : "");
        break;
      }
      case "copy": {
        const text = tail(rest, 0);
        const said = (word) => () => deliver(tag, word);
        if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(said("copied"), said("refused"));
        } else {
          queueMicrotask(said("refused"));
        }
        break;
      }
      case "hash":
        // The browser fires `hashchange` itself, which is what a `Location` watch listens to.
        if (typeof location !== "undefined") location.hash = rest[0] ?? "";
        break;
      case "focus": {
        const el = root.querySelector ? root.querySelector(rest[0]) : null;
        if (el && el.focus) el.focus();
        break;
      }
      case "store":
        try { localStorage.setItem(rest[0], tail(rest, 1)); } catch {}
        break;
      case "load": {
        let held = "";
        try { held = localStorage.getItem(rest[0]) ?? ""; } catch {}
        deliver(tag, held);
        break;
      }
      case "go":
        if (typeof history !== "undefined") history.pushState(null, "", rest[0]);
        // `pushState` fires nothing, so a `Location` watch is told here or never.
        for (const told of whereabouts) told();
        break;
      case "cancel": {
        const ctrl = inFlight.get(tag);
        if (ctrl) { ctrl.abort(); inFlight.delete(tag); }
        stop(tag);
        break;
      }
    }
  };

  // ---- subscriptions: what to keep listening to, diffed between frames -------------------------
  //
  // **The set is a function of the state**, exactly as the view is. So the driver compares what the
  // component asks for now with what it asked for last time, and adds or removes the difference.
  // There is no `onMounted`, no cleanup function to forget, and stopping something is a state change
  // rather than a call.
  const live = new Map();
  let asked = new Map();

  const whereabouts = new Set();
  const hasDocument = typeof document !== "undefined" && typeof document.addEventListener === "function";

  const stop = (tag) => {
    const held = live.get(tag);
    if (!held) return;
    if (held.kind === "every") clearInterval(held.handle);
    if (held.kind === "key" || held.kind === "claim") removeEventListener("keydown", held.handle);
    if (held.kind === "socket") held.handle.close();
    if (held.kind === "location") {
      removeEventListener("hashchange", held.handle);
      removeEventListener("popstate", held.handle);
      whereabouts.delete(held.handle);
    }
    if (held.kind === "visibility" && hasDocument) {
      document.removeEventListener("visibilitychange", held.handle);
    }
    live.delete(tag);
  };

  // A watch that reports a CONDITION — where the page is, whether it is shown — says it once when it
  // starts, because "tell me when it changes" with no first answer leaves the component guessing
  // until the visitor does something. Deferred, because `start` runs while the watches are being
  // settled and a delivery settles them again.
  const sayFirst = (tag, handle, text) => queueMicrotask(() => {
    const held = live.get(tag);
    if (held && held.handle === handle) deliver(tag, text());
  });

  const start = (tag, spec) => {
    const [kind, ...rest] = spec;
    if (kind === "every") {
      live.set(tag, { kind, spec, handle: setInterval(() => deliver(tag, ""), Number(rest[0])) });
    } else if (kind === "key") {
      const want = rest[0];
      const handle = (ev) => { if (keyMatches(want, ev)) deliver(tag, want); };
      addEventListener("keydown", handle);
      live.set(tag, { kind, spec, handle });
    } else if (kind === "claim") {
      // **Claimed means the browser's default is prevented — for THIS key, inside THIS element.**
      // Tab indents in the editor and still moves focus everywhere else on the page, which a global
      // claim could not say. The selection rides along because the keys worth claiming in a field
      // are the ones that edit it at the caret.
      const [where, want] = rest;
      const handle = (ev) => {
        if (!keyMatches(want, ev)) return;
        const t = ev.target;
        if (where && !(t && t.closest && t.closest(where))) return;
        ev.preventDefault();
        const caret = t && typeof t.selectionStart === "number" ? selectionOf(t) : "\t";
        deliver(tag, want + "\t" + caret);
      };
      addEventListener("keydown", handle);
      live.set(tag, { kind, spec, handle });
    } else if (kind === "location") {
      const where = () => typeof location === "undefined" ? "\t\t\t\t"
        : [location.href, location.origin, location.pathname, location.search, location.hash].join("\t");
      const handle = () => deliver(tag, where());
      addEventListener("hashchange", handle);
      addEventListener("popstate", handle);
      whereabouts.add(handle);
      live.set(tag, { kind, spec, handle });
      sayFirst(tag, handle, where);
    } else if (kind === "visibility") {
      const shown = () => hasDocument && document.visibilityState === "hidden" ? "hidden" : "visible";
      const handle = () => deliver(tag, shown());
      if (hasDocument) document.addEventListener("visibilitychange", handle);
      live.set(tag, { kind, spec, handle });
      sayFirst(tag, handle, shown);
    } else if (kind === "socket") {
      const sock = new WebSocket(rest[0]);
      sock.addEventListener("message", (ev) => deliver(tag, String(ev.data)));
      live.set(tag, { kind, spec, handle: sock });
    }
  };

  const settleWatches = () => {
    // Anything no longer asked for, stopped. Anything asked for differently, restarted — comparing
    // the whole spec rather than only the tag, so changing an interval's period actually changes it.
    for (const [tag, held] of [...live]) {
      const want = asked.get(tag);
      if (!want || want.join("\t") !== held.spec.join("\t")) stop(tag);
    }
    for (const [tag, spec] of asked) if (!live.has(tag)) start(tag, spec);
  };

  first(write("state", state));
  paint();
  if (watch) { asked = new Map(); watch(write("state", state)); settleWatches(); }

  // One handler run: the next state, the page, the subscriptions, then whatever it asked for. An
  // event calls this at once; `on:file` calls it when the bytes have been read.
  const fire = (handler, key, value) => {
    asked = new Map();
    frame(handler, write("key", key), write("value", value), write("state", state));
    paint();
    settleWatches();
    while (pending.length) perform(pending.shift());
  };

  // ONE delegated listener per event kind. The page carries `data-star-h` indices and nothing
  // executable, so there is no inline handler anywhere and nothing bound to a node the reconciler
  // will replace. `pointercancel` is not an event star accepts; it is how `on:track` learns that a
  // drag ended without a `pointerup` — the browser took the pointer for a scroll.
  for (const kind of [...WIRED, "pointercancel"]) listen(kind, CAPTURED.has(kind));
  listenDeclared();

  function listen(kind, capture) {
    heard.add(kind);
    root.addEventListener(kind, (ev) => {
      // A file dragged over a button INSIDE a drop zone is still over the zone, so the drag events
      // look for the zone first; everything else answers to the nearest handler, as it always has.
      const zone = (kind === "dragover" || kind === "drop") && ev.target.closest
        ? ev.target.closest('[data-star-on="file"]') : null;
      const el = zone || (ev.target.closest ? ev.target.closest("[data-star-h]") : null);
      if (!el) return;

      // The handler index is per EVENT as well as per element: `on:click` and `on:input` on the same
      // element are two handlers, and the attribute names which.
      const attr = el.getAttribute("data-star-h");
      if (attr === null) return;
      const declared = el.getAttribute("data-star-on");

      // star's own two events, each made of several DOM ones. Answered before the strict match
      // below, which would otherwise refuse `pointerdown` for an element that asked for `track`.
      if (declared === "track" && TRACKED.has(kind)) {
        const keyed = el.closest("[data-star-key]");
        track(kind, ev, el, BigInt(attr), keyed ? keyed.getAttribute("data-star-key") : "");
        return;
      }
      if (declared === "file" && (kind === "change" || kind === "drop" || kind === "dragover")) {
        if (kind !== "change") ev.preventDefault();
        if (kind === "dragover") return;
        const keyed = el.closest("[data-star-key]");
        const list = kind === "drop" ? (ev.dataTransfer && ev.dataTransfer.files) : el.files;
        deliverFiles(list, el, BigInt(attr), keyed ? keyed.getAttribute("data-star-key") : "");
        // The same file picked twice is a second pick, and a field still holding it fires no change.
        if (kind === "change") { try { el.value = ""; } catch {} }
        return;
      }
      if (PREVENT.has(kind)) ev.preventDefault();

      // **The event the document asked for, or nothing.** Without this the index alone decided, so
      // every one of the kinds below reached every handler: `on:click` ran on `mouseover`, on
      // `keydown`, on `focus`. In a real app that is a save button firing because the pointer crossed
      // it — and once the reconciler patches the DOM under the cursor, the resulting `mouseover`
      // starts the next one. Measured against a real Laravel route: 495 writes, no click.
      // **Strict, and a missing attribute fires NOTHING.** Treating absence as permission is the
      // hole this closes: `data-star-on` is emitted for every handler star generates, so the only
      // markup without it is stale or hand-written, and firing an unknown handler on an unknown event
      // is how a save button came to run on `mouseover`. The client repaints from the module on mount,
      // so server HTML from an older build carries the attribute a moment later — losing a click
      // during load is the cheaper failure by a wide margin.
      if (declared !== kind) return;

      const handler = BigInt(attr);

      // WHICH ROW, read from the DOM rather than remembered: rows move, and the key moves with them.
      const keyed = el.closest("[data-star-key]");
      const key = keyed ? keyed.getAttribute("data-star-key") : "";

      fire(handler, key, valueOf(kind, ev, el));
    }, capture);
  }

  return {
    get state() { return state; },
    get html() { return html; },
    get mounts() { return mounts; },
  };
}
