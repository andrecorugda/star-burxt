---
layout: default
title: Your first star component
section: guides
description: "From an empty folder to a component running in your browser, one step at a time — for anyone who has written a Svelte or Vue component."
---

{% raw %}

# Your first star component

From an empty folder to a counter running in your browser, then a second component inside it, then a
UI library on top. Every command and every file is shown in full, and **this page is run exactly as
written** on every change to star-burxt — `tools/guides.bx` reads it, writes the files, runs the
commands and compares what they print with what is shown here.

## If you know Svelte or Vue

star-burxt sits where those frameworks sit, and most of what you know carries over:

- **One file is one component.** A `.sbmx` file holds the markup, the state, the logic that changes
  the state, and the component's own styles — the way a `.svelte` or `.vue` file does.
- **It reacts as the state changes.** You never touch the page. A click produces a new state, and the
  page is brought up to date with it — patched in place, so typing in a field never loses the caret.
- **Components compose, with typed props.** A component declares what it takes, and a call that gives
  the wrong thing — or forgets something — is refused before the page exists.
- **UI libraries plug in.** Tailwind, Bootstrap and web components such as Shoelace go in the page's
  `<head>`, exactly as their own documentation says, and their class names, elements and events are
  yours to use. [Using a UI library](ui-libraries.html) has each one, worked.

Here is the same counter three ways.

**Svelte**

```svelte
<script>
  let count = $state(0);
</script>

<button onclick={() => count++}>
  Clicked {count} times
</button>
```

**Vue**

```vue
<script setup>
import { ref } from 'vue'
const count = ref(0)
</script>

<template>
  <button @click="count++">Clicked {{ count }} times</button>
</template>
```

**star-burxt**

```sbmx
===bx
class Model { count: Int }

enum Msg { Clicked }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Clicked => { return Model { count: m.count + 1 }; }
    }
}
===

:props: model: Model
:!props:

:button: on:click=Msg.Clicked
Clicked {{ to_string(model.count) }} times
:!button:
```

The shape is the same: logic at the top, markup below, a value shown in the markup, a click that
changes it. **What differs is worth knowing before you start, because none of it is an accident:**

- **The state is a value, and it is replaced rather than changed.** There is no `count++`. A click
  sends a *message* — `Msg.Clicked` says what happened — and `update` returns the next state. It is the
  Elm architecture, and it means the whole of what a component can do to its state is in one `match`
  you can read top to bottom, or call from a test.
- **Mistakes are refused when you build, not found when you click.** A misspelled field, a number
  shown where text was expected, a message that does not exist, a prop a component never declared:
  each stops `star-check` with a message, and you will see two of them below. Svelte and Vue find most
  of these at run time, or not at all.
- **It runs as WebAssembly.** Your component is compiled to a `.wasm` of a few kilobytes, and a small
  driver (`app.js`, which you copy once and never edit) puts its output on the page and hands events
  back. You write no JavaScript.
- **You write two functions a framework would hide.** A browser build has to keep the state between
  two clicks, and Burxt keeps nothing between two calls, so the component converts its state to text
  and back — `to_text` and `from_text`, about twenty lines in step 3. It is a gap, recorded on
  [What's not built yet](../not-done.html), and it is also why your state can be printed, saved or
  pasted into a bug report as it is.
- **There is no dev server with hot reload.** You rebuild with one command and refresh the page.

## 1. Before you start

You need Burxt 1.3.0 or newer, which brings everything else with it — see
[burxt-lang.org/install](https://burxt-lang.org/install.html). Check that it is there:

```sh
burxt --version
```

## 2. Get star's commands

Make an empty folder to work in, and build star's commands inside it:

```sh
mkdir star-start
cd star-start
git clone --branch v0.4.0 https://github.com/andrecorugda/star-burxt
cd star-burxt
burxt fetch
burxt build examples/generate.bx -o star-generate
burxt build examples/check.bx -o star-check
burxt build examples/build.bx -o star-build
cd ..
export PATH="$PWD/star-burxt:$PATH"
```

`burxt fetch` brings in BMX, which star uses to read your documents. The `export` puts the three
commands on your `PATH` for this terminal; open a new terminal and you run it again from `star-start`.

## 3. Write the component

Make a folder for the app:

```sh
mkdir counter
cd counter
```

and in it, a file called `Counter.sbmx`:

**`Counter.sbmx`**

```sbmx
===bx
use "std/json.bx";

class Model { count: Int }

enum Msg { Increment, Decrement, Reset }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Increment => { return Model { count: m.count + 1 }; }
        Decrement => { return Model { count: m.count - 1 }; }
        Reset     => { return Model { count: 0 }; }
    }
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("count", json_int(m.count)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    match json_parse(text) {
        Error(e) => { return Model { count: 0 }; }
        Ok(v) => {
            match json_at(v, "count") {
                None => { return Model { count: 0 }; }
                Some(x) => {
                    match json_as_int(x) {
                        None => { return Model { count: 0 }; }
                        Some(n) => { return Model { count: n }; }
                    }
                }
            }
        }
    }
}
===

===style.local
.buttons { display: flex; gap: .5rem; }
===

:props: model: Model
:!props:

# Counter

The count is {{ to_string(model.count) }}.

:div: class=buttons
:button: on:click=Msg.Decrement
−
:!button:

:button: on:click=Msg.Increment
+
:!button:

:button: on:click=Msg.Reset
reset
:!button:
:!div:
```

Read it from the top:

- **`===bx` … `===`** is the logic, in Burxt. `Model` is the state, `Msg` is everything that can
  happen to it, and `update` says what each message does. `to_text` and `from_text` turn the state
  into JSON and back, so the page can hold it between clicks — `from_text` decides what a missing or
  damaged value starts as, and here that is zero.
- **`===style.local`** is CSS that applies to this component and nothing else. star rewrites the
  selectors so `.buttons` here cannot touch a `.buttons` anywhere else.
- **`:props: model: Model`** says what the markup is given. The rest is the markup: Markdown for
  text, `:name:` … `:!name:` for an element, and `{{ … }}` for a value.
- **`on:click=Msg.Increment`** sends that message when the button is clicked.

## 4. Check it

```sh
star-check Counter.sbmx
```

```text
Counter.check.bx: no errors
Counter.sbmx: no problems
```

`star-check` reads the document, applies star's rules, turns it into Burxt and asks the compiler to
judge that. Use it while you write: it is faster than a build and reports the same problems.

## 5. Make a mistake on purpose

Here is a component that shows a number where the page expects text — the slip `{{ count }}` makes in
any framework, and one most of them print without complaint:

**`Oops.sbmx`**

```sbmx
:props: count: Int
:!props:

The count is {{ count }}.
```

```sh
star-check Oops.sbmx
```

```text
error: in the call to `html_text`, `value` (argument 1) must be String, but it has type Int
```

The message is the compiler's, about the Burxt your document became — `html_text(count)` is your
`{{ count }}` — and the fix is the one the counter already uses, `{{ to_string(count) }}`. Nothing was
built, so nothing broken reached a browser.

## 6. Build it

```sh
star-build Counter.sbmx counter
```

```text
./counter.wasm
```

That is the whole build: the document became Burxt, the Burxt became a WebAssembly object, and the
object was linked into `counter.wasm`. Two more files appeared beside it — `counter.bx`, the Burxt
your document turned into, which you are welcome to read, and `Counter.css`, your style section with
its selectors scoped. On the way it prints a `not linked:` line from the compiler; that is about the
step `star-build` does next, and you can ignore it.

## 7. Put it on a page

The page needs star's two small driver files, copied from the checkout once:

```sh
cp ../star-burxt/examples/app.js ../star-burxt/examples/reconcile.js .
```

and a page of your own:

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Counter</title>
<link rel="stylesheet" href="./Counter.css">
<style>body { font-family: system-ui, sans-serif; margin: 2rem; }</style>
</head>
<body>
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./counter.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'counter',
    reconcile,
  });
</script>
</body>
</html>
```

The page is yours: star never writes it. `component: 'counter'` is the name you gave `star-build`,
and `reconcile` makes the driver patch the page rather than replace it.

## 8. Serve it

A browser will not load WebAssembly from a `file://` page, so the folder needs a web server. This one
is written in Burxt — it serves the folder it is started in. Go up to `star-start` and save it there,
so every app you make can use it:

```sh
cd ..
```

**`serve.bx`**

```burxt
// A development server for the folder it is started in: ../serve 8000
use "std/http.bx";
use "std/files.bx";
use "std/string.bx";
use "std/os.bx";

class Folder { root: String }

pure function kind(path: String) -> String {
    if string_ends_with(path, ".html") { return "text/html; charset=utf-8"; }
    if string_ends_with(path, ".js") { return "text/javascript"; }
    if string_ends_with(path, ".css") { return "text/css"; }
    if string_ends_with(path, ".wasm") { return "application/wasm"; }
    return "application/octet-stream";
}

implement Handler for Folder {
    function (self) handle(request: HttpRequest) -> HttpResponse allocates touches files {
        let mutable path: String = request.path;
        if path == "/" { path = "/index.html"; }
        let mutable headers: [HttpHeader] = [];
        if string_contains(path, "..") {
            return HttpResponse { status: 404, headers: headers, body: "" };
        }
        match file_read_bytes(self.root + path) {
            None => { return HttpResponse { status: 404, headers: headers, body: "not found" }; }
            Some(bytes) => {
                let h: Int = push(headers, HttpHeader { name: "content-type", value: kind(path) });
                return HttpResponse { status: 200, headers: headers, body: from_bytes(bytes) };
            }
        }
    }
}

let port: Int = string_to_int(os_arg(1), 8000);
let here: Folder = Folder { root: "." };
let folder: dynamic Handler = here;
print("serving this folder on http://localhost:" + to_string(port) + "/");
match http_serve(port, folder, 1048576) {
    None => { print_error("cannot listen on " + to_string(port)); exit(1); }
    Some(served) => { }
}
```

Build it, go back into the app, and start it:

```sh
burxt build serve.bx -o serve
cd counter
../serve 8000
```

Open **http://localhost:8000/** and click. It is a development server: it answers one request at a
time, and it listens on every network interface, so anyone on your network can reach it while it
runs. Stop it with Ctrl-C. Leave it running for the rest of this page — after each rebuild, refresh
the browser.

## 9. A component inside a component

Open a second terminal in `star-start/counter` (run the `export` line from step 2 again in it, from
`star-start`). Make a component that shows one number with a label:

**`Stat.sbmx`**

```sbmx
===style.local
.stat  { padding: .75rem 1rem; border: 1px solid #ddd; border-radius: 8px; }
.label { display: block; font-size: .8rem; color: #666; }
.big   { font-size: 1.6rem; font-weight: 600; }
===

:props: label: String, amount: Int
:!props:

:div: class=stat
:span: class=label
{{ label }}
:!span:

:span: class=big
{{ to_string(amount) }}
:!span:
:!div:
```

It has no `===bx` section, so it has no state of its own: it shows what it is given. **`label` and
`amount` are its props, and they have types.** Now use it from the counter. Two lines change in
`Counter.sbmx` — an import at the top of the `===bx` section, and two `:Stat:` calls where the
sentence was — plus a `.stats` row in its style:

**`Counter.sbmx`**

```sbmx
===bx
use "std/json.bx";
use "./Stat.sbmx";

class Model { count: Int }

enum Msg { Increment, Decrement, Reset }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Increment => { return Model { count: m.count + 1 }; }
        Decrement => { return Model { count: m.count - 1 }; }
        Reset     => { return Model { count: 0 }; }
    }
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("count", json_int(m.count)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    match json_parse(text) {
        Error(e) => { return Model { count: 0 }; }
        Ok(v) => {
            match json_at(v, "count") {
                None => { return Model { count: 0 }; }
                Some(x) => {
                    match json_as_int(x) {
                        None => { return Model { count: 0 }; }
                        Some(n) => { return Model { count: n }; }
                    }
                }
            }
        }
    }
}
===

===style.local
.stats   { display: flex; gap: 1rem; margin-bottom: 1rem; }
.buttons { display: flex; gap: .5rem; }
===

:props: model: Model
:!props:

# Counter

:div: class=stats
:Stat: label=Count amount={{ model.count }}
:!Stat:

:Stat: label=Doubled amount={{ model.count * 2 }}
:!Stat:
:!div:

:div: class=buttons
:button: on:click=Msg.Decrement
−
:!button:

:button: on:click=Msg.Increment
+
:!button:

:button: on:click=Msg.Reset
reset
:!button:
:!div:
```

```sh
star-build Counter.sbmx counter
```

```text
./counter.wasm
```

Refresh the browser: two cards, and both follow the buttons. `Stat.css` was written too, and
`Counter.css` imports it, so the page needed no change.

**Now forget a prop.** A call that leaves `label` out is refused, by name, before anything is built:

**`Forgot.sbmx`**

```sbmx
===bx
use "./Stat.sbmx";

class Model { count: Int }
enum Msg { Nothing }

pure function update(msg: Msg, m: Model) -> Model { return m; }
===

:props: model: Model
:!props:

:Stat: amount={{ model.count }}
:!Stat:
```

```sh
star-check Forgot.sbmx
```

```text
`Stat` needs `label`, and this call does not give it. Its props are `label: String, amount: Int`
```

Give it `{{ "three" }}` for `amount` instead and the compiler refuses that too: `amount` is an `Int`.

## 10. Add a UI library

Last, make the buttons Shoelace's. A UI library goes in the page's `<head>`, exactly as its own
documentation says — two tags for Shoelace, pinned to a version with the hash the CDN serves:

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Counter</title>
<link rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/themes/light.css"
      integrity="sha384-VNjXcWTFgkXi1VXtuRlXBLNB44AvISAfti9WbOPCBCiNPnUpJ6dHx1Y3XmTii9pB"
      crossorigin="anonymous">
<script type="module"
        src="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/shoelace-autoloader.js"
        integrity="sha384-of8LXlkyMCAT14b4mQEBHRclQhowQAA+z328bANMFZBR6em9yjBEmyaeq59nXe/x"
        crossorigin="anonymous"></script>
<link rel="stylesheet" href="./Counter.css">
<style>body { font-family: system-ui, sans-serif; margin: 2rem; }</style>
</head>
<body>
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./counter.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'counter',
    reconcile,
  });
</script>
</body>
</html>
```

Then the buttons become `sl-button` elements. A web component is written like any other element —
`:sl-button:` — and its attributes and events are the ones its documentation lists. Only the
`buttons` block of `Counter.sbmx` changes; here is the whole file again so you can copy it:

**`Counter.sbmx`**

```sbmx
===bx
use "std/json.bx";
use "./Stat.sbmx";

class Model { count: Int }

enum Msg { Increment, Decrement, Reset }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Increment => { return Model { count: m.count + 1 }; }
        Decrement => { return Model { count: m.count - 1 }; }
        Reset     => { return Model { count: 0 }; }
    }
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("count", json_int(m.count)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    match json_parse(text) {
        Error(e) => { return Model { count: 0 }; }
        Ok(v) => {
            match json_at(v, "count") {
                None => { return Model { count: 0 }; }
                Some(x) => {
                    match json_as_int(x) {
                        None => { return Model { count: 0 }; }
                        Some(n) => { return Model { count: n }; }
                    }
                }
            }
        }
    }
}
===

===style.local
.stats   { display: flex; gap: 1rem; margin-bottom: 1rem; }
.buttons { display: flex; gap: .5rem; }
===

:props: model: Model
:!props:

# Counter

:div: class=stats
:Stat: label=Count amount={{ model.count }}
:!Stat:

:Stat: label=Doubled amount={{ model.count * 2 }}
:!Stat:
:!div:

:div: class=buttons
:sl-button: on:click=Msg.Decrement
−
:!sl-button:

:sl-button: variant=primary on:click=Msg.Increment
+
:!sl-button:

:sl-button: variant=text on:click=Msg.Reset
reset
:!sl-button:
:!div:
```

```sh
star-build Counter.sbmx counter
```

```text
./counter.wasm
```

Refresh, and the buttons are Shoelace's. `variant=primary` is a Shoelace attribute that star passes
through as it is: an element with a hyphen in its name is a custom element, and star lets it take any
lowercase attribute and any event it dispatches — `on:sl-change`, `on:sl-input`, `on:sl-after-hide`.

## Where to go now

- **[Using a UI library](ui-libraries.html)** — Tailwind, Bootstrap, Shoelace's own events, and
  publishing your components as a library other projects install.
- **[The guide](../guide/01-your-first-component.html)** — the same ground slower, one idea per
  chapter: data, events, lists, money, and a real application with fetching and a server.
- **[When it says no](../refusals.html)** — every refusal, with what to write instead.
- **[What's not built yet](../not-done.html)** — read this before choosing star-burxt for real work.

{% endraw %}
