---
layout: default
title: Using a UI library
section: guides
description: "Tailwind, Bootstrap, Shoelace and your own component library on a star app — the head tags, the package lines, and a complete example of each."
---

{% raw %}

# Using a UI library

star does not ship a component library and does not need one. **Anything a plain HTML page can use, a
star component can use**, because what star produces is a plain HTML page: the library goes in the
`<head>`, and your component uses its class names, its elements and its events. This page builds four
small apps — one each with Tailwind, Bootstrap and Shoelace, and one that installs components from a
library package — and, like [Your first component](your-first-component.html), **it is run exactly as
written** on every change: `tools/guides.bx` writes each file and runs each command shown here.

| a library that is | works? | how |
|---|---|---|
| **CSS** — Tailwind, Bootstrap's CSS, Bulma, Pico, your own | yes | its stylesheet in the head, its classes in `class=` |
| **web components** — Shoelace, Material Web, Ionic, your own | yes | its loader in the head; `:sl-button:` is an element like any other, and `on:sl-change` hears its events |
| **a star component library** — `.sbmx` files in a package | yes, Burxt 1.5.0 or newer | a `dependency` line, then `use "lib/Card.sbmx";` |
| **JavaScript behaviour** — Bootstrap's dropdowns and modals | no — drive it from the model | `open={{ model.open }}`; the model is the one place state lives |
| **React or Vue components** — MUI, Ant Design, Vuetify | no | they are React or Vue programs; use the library's CSS or web-component edition if it has one |

The edges of the "yes" rows — a component property that only takes an array, a method like
`dialog.show()` — are listed on [What's not built yet](../not-done.html).

## Set up

If you followed [Your first component](your-first-component.html), you have all of this: go to your
`star-start` folder, run its `export` line, and skip to [Tailwind](#tailwind). Otherwise, in an empty
folder:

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

and the development server from that guide, saved in `star-start`:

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

```sh
burxt build serve.bx -o serve
```

Each app below lives in its own folder under `star-start`, with star's two driver files copied in.

## Tailwind

Tailwind reads the `class` attributes on the page and writes the CSS they need — for the markup star
renders first, and for every class the model changes later. **Nothing about it is star-specific**: a
utility such as `md:grid-cols-3` or `dark:bg-slate-900` is an attribute value like any other.

```sh
mkdir tailwind
cd tailwind
cp ../star-burxt/examples/app.js ../star-burxt/examples/reconcile.js .
```

**`Plans.sbmx`**

```sbmx
===bx
use "std/json.bx";

class Model { dark: Bool, chosen: Int }
enum Msg { Theme, Choose(String) }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Theme     => { return Model { dark: !m.dark, chosen: m.chosen }; }
        Choose(k) => { return Model { dark: m.dark, chosen: string_to_int(k, 1) }; }
    }
}

class Plan { id: Int, name: String, price: String }

pure function all_plans() -> [Plan] allocates {
    let mutable out: [Plan] = [];
    let a: Int = push(out, Plan { id: 1, name: "Hobby", price: "$0" });
    let b: Int = push(out, Plan { id: 2, name: "Team", price: "$12" });
    let c: Int = push(out, Plan { id: 3, name: "Scale", price: "$40" });
    return out;
}

// Utilities are text, so a class can be chosen by the model like any other value.
pure function page(m: Model) -> String {
    if m.dark { return "dark"; }
    return "";
}

pure function card(m: Model, p: Plan) -> String allocates {
    let base: String = "rounded-2xl border p-6 text-left bg-white border-slate-200 dark:bg-slate-800 dark:border-slate-700";
    if p.id == m.chosen { return base + " ring-2 ring-indigo-500"; }
    return base;
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("dark", json_truth(m.dark)));
    let b: Int = push(f, json_field("chosen", json_int(m.chosen)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    let mutable dark: Bool = false;
    let mutable chosen: Int = 2;
    match json_parse(text) {
        Error(e) => { }
        Ok(v) => {
            match json_at(v, "dark") {
                None => { }
                Some(x) => { match json_as_truth(x) { None => { } Some(b) => { dark = b; } } }
            }
            match json_at(v, "chosen") {
                None => { }
                Some(x) => { match json_as_int(x) { None => { } Some(n) => { chosen = n; } } }
            }
        }
    }
    return Model { dark: dark, chosen: chosen };
}
===

:props: model: Model
:!props:

:div: class={{ page(model) }}
    :main: class="min-h-screen bg-slate-50 p-8 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
        :div: class="mb-6 flex items-center justify-between"
            :h1: class="text-3xl font-bold" child="Pick a plan" :!h1:
            :button: class="rounded-lg bg-slate-900 px-4 py-2 text-white dark:bg-white dark:text-slate-900" child="Light / dark" on:click=Msg.Theme :!button:
        :!div:
        :div: class="grid grid-cols-1 gap-6 md:grid-cols-3"
            :for: plan in all_plans() key to_string(plan.id)
                :button: class={{ card(model, plan) }} on:click=Msg.Choose(key)
                    :span: class="block text-sm font-semibold uppercase text-indigo-600 dark:text-indigo-400" child={plan.name} :!span:
                    :span: class="mt-2 block text-4xl font-bold" child={plan.price} :!span:
                :!button:
            :!for:
        :!div:
    :!main:
:!div:
```

The page: Tailwind's browser build from its CDN, pinned to a version with the hash the CDN serves, and
one line telling it that `dark:` follows a `dark` class — the one `page(model)` puts on the outer
element — rather than the operating system's setting:

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Plans</title>
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5/dist/index.global.js"
        integrity="sha384-t+qLIxS5zM/KF99/doWY+dxTsavdvgayaZt8A9ntLsUjEkiXzYl5M3Ij8zVFPL9j"
        crossorigin="anonymous"></script>
<style type="text/tailwindcss">
  @custom-variant dark (&:where(.dark, .dark *));
</style>
</head>
<body>
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./plans.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'plans',
    reconcile,
  });
</script>
</body>
</html>
```

```sh
star-build Plans.sbmx plans
```

```text
./plans.wasm
```

```sh
../serve 8000
```

Open **http://localhost:8000/**: choose a plan, switch to dark and back. **For production**, build a
stylesheet with the Tailwind CLI instead of loading the browser build — with an `@source` line naming
the folder that holds your `.sbmx` files, since that is where the class names are written — and link the
stylesheet it writes.

Stop the server with Ctrl-C and go back up for the next one:

```sh
cd ..
```

## Bootstrap

Bootstrap's CSS — its grid, cards, forms, buttons and alerts — is a stylesheet and class names, so it
works as it is. **Bootstrap's JavaScript is the part to leave out.** Its dropdowns and modals keep
their open/closed state in the page, behind the model's back; in a star component the model decides
what is shown, so an alert is an `:if:` and a modal is a model field.

```sh
mkdir bootstrap
cd bootstrap
cp ../star-burxt/examples/app.js ../star-burxt/examples/reconcile.js .
```

**`Signup.sbmx`**

```sbmx
===bx
use "std/string.bx";
use "std/json.bx";

class Model { email: String, sent: Bool }
enum Msg { Email(String), Send, Dismiss }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Email(v) => { return Model { email: v, sent: false }; }
        Send     => { return Model { email: m.email, sent: true }; }
        Dismiss  => { return Model { email: m.email, sent: false }; }
    }
}

// Something before the `@` and a dot after it: enough that a half-typed address reads as invalid.
pure function valid(m: Model) -> Bool {
    let at: Int = string_find(m.email, "@");
    if at < 1 { return false; }
    let rest: String = substring(m.email, at + 1, len(m.email) - at - 1);
    let dot: Int = string_find(rest, ".");
    return dot > 0 && dot < len(rest) - 1;
}

pure function field(m: Model) -> String allocates {
    if len(m.email) == 0 { return "form-control"; }
    if valid(m) { return "form-control is-valid"; }
    return "form-control is-invalid";
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("email", json_text(m.email)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    let mutable email: String = "";
    match json_parse(text) {
        Error(e) => { }
        Ok(v) => {
            match json_at(v, "email") {
                None => { }
                Some(x) => { match json_as_text(x) { None => { } Some(t) => { email = t; } } }
            }
        }
    }
    return Model { email: email, sent: false };
}
===

:props: model: Model
:!props:

:div: class="container py-5"
    :div: class="card shadow-sm mx-auto" style="max-width: 32rem"
        :div: class=card-body
            :h1: class="h4 card-title mb-4" child="Start a trial" :!h1:
            :div: class=mb-3
                :label: class=form-label for=email child="Work email" :!label:
                :input: id=email type=email class={{ field(model) }} placeholder="you@company.com" value={{ model.email }} on:input=Msg.Email(value) :!input:
                :div: class=invalid-feedback child="That does not look like an email address." :!div:
            :!div:
            :button: class="btn btn-primary" disabled={{ !valid(model) }} child="Start trial" on:click=Msg.Send :!button:
        :!div:
    :!div:

    :if: model.sent
        :div: class="alert alert-success mx-auto mt-4" style="max-width: 32rem" role=alert
            :p: class=mb-2 child={"We have sent a link to " + model.email + "."} :!p:
            :button: class="btn btn-sm btn-outline-success" child=Dismiss on:click=Msg.Dismiss :!button:
        :!div:
    :!if:
:!div:
```

`disabled={{ !valid(model) }}` is a condition, so the attribute is present while the address is
invalid and gone once it is not. Bootstrap's own `is-invalid` class shows its red outline and its
`invalid-feedback` message, chosen by `field(model)`.

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign up</title>
<link rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
      integrity="sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX"
      crossorigin="anonymous">
</head>
<body class="bg-body-tertiary">
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./signup.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'signup',
    reconcile,
  });
</script>
</body>
</html>
```

```sh
star-build Signup.sbmx signup
```

```text
./signup.wasm
```

```sh
../serve 8000
```

Type an address: the field turns red while it is half-typed and green when it is whole, and the
button wakes up. Stop the server and go back up:

```sh
cd ..
```

## Shoelace

Shoelace is a library of **web components** — `sl-input`, `sl-switch`, `sl-dialog` — and the same rules
cover Material Web, Ionic, Lion, or a custom element you wrote. Three things are worth knowing:

- **An element with a hyphen in its name is a custom element**, and star lets it take any lowercase
  attribute (`variant=primary`, `clearable`), holds any children, and is never mistaken for a component
  you forgot to import.
- **`on:` hears the element's own events.** `on:sl-input`, `on:sl-change`, `on:sl-after-hide` — any
  name the element dispatches. star listens for a name the first time a view uses it.
- **`value` is what the event carried**, taken from the first of these that has one: the event's
  `detail.checked` or `detail.value`, the element's `checked` (for anything that has one, so a switch
  says `true` or `false`) or `value`, then the event's `detail` itself.

```sh
mkdir shoelace
cd shoelace
cp ../star-burxt/examples/app.js ../star-burxt/examples/reconcile.js .
```

**`Profile.sbmx`**

```sbmx
===bx
use "std/json.bx";

class Model { name: String, rating: Int, notify: Bool, open: Bool }
enum Msg { Named(String), Rated(String), Notify(String), Save, Closed }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Named(v)  => { return Model { name: v, rating: m.rating, notify: m.notify, open: false }; }
        Rated(v)  => { return Model { name: m.name, rating: string_to_int(v, 0), notify: m.notify, open: false }; }
        Notify(v) => { return Model { name: m.name, rating: m.rating, notify: v == "true", open: false }; }
        Save      => { return Model { name: m.name, rating: m.rating, notify: m.notify, open: true }; }
        Closed    => { return Model { name: m.name, rating: m.rating, notify: m.notify, open: false }; }
    }
}

pure function summary(m: Model) -> String allocates {
    let mutable out: String = m.name + " gave " + to_string(m.rating) + " stars";
    if m.notify { out = out + " and wants updates"; }
    return out + ".";
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("name", json_text(m.name)));
    let b: Int = push(f, json_field("rating", json_int(m.rating)));
    let c: Int = push(f, json_field("notify", json_truth(m.notify)));
    let d: Int = push(f, json_field("open", json_truth(m.open)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    let mutable name: String = "";
    let mutable rating: Int = 3;
    let mutable notify: Bool = true;
    let mutable open: Bool = false;
    match json_parse(text) {
        Error(e) => { }
        Ok(v) => {
            match json_at(v, "name") {
                None => { }
                Some(x) => { match json_as_text(x) { None => { } Some(t) => { name = t; } } }
            }
            match json_at(v, "rating") {
                None => { }
                Some(x) => { match json_as_int(x) { None => { } Some(n) => { rating = n; } } }
            }
            match json_at(v, "notify") {
                None => { }
                Some(x) => { match json_as_truth(x) { None => { } Some(b) => { notify = b; } } }
            }
            match json_at(v, "open") {
                None => { }
                Some(x) => { match json_as_truth(x) { None => { } Some(b) => { open = b; } } }
            }
        }
    }
    return Model { name: name, rating: rating, notify: notify, open: open };
}
===

===style.local
.panel { display: block; max-width: 30rem; margin: 2rem auto; }
.stack { display: grid; gap: 1.25rem; }
===

:props: model: Model
:!props:

:sl-card: class=panel
    :div: class=stack
        :sl-input: label="Your name" placeholder="Ada Lovelace" value={{ model.name }} clearable on:sl-input=Msg.Named(value) :!sl-input:
        :sl-rating: label=Rating value={{ to_string(model.rating) }} on:sl-change=Msg.Rated(value) :!sl-rating:
        :sl-switch: checked={{ model.notify }} on:sl-change=Msg.Notify(value)
        Send me updates
        :!sl-switch:
        :sl-button: variant=primary disabled={{ len(model.name) == 0 }} on:click=Msg.Save
        Save
        :!sl-button:
    :!div:

    :sl-dialog: label=Saved open={{ model.open }} on:sl-after-hide=Msg.Closed
        :p: child={summary(model)} :!p:
    :!sl-dialog:
:!sl-card:
```

The dialog is a model field: **Save** sets `open`, star writes `open` on the `sl-dialog`, and when the
person closes it — the ✕, Escape, or a click outside — Shoelace dispatches `sl-after-hide` and the
model clears the field again. The page says what is open; the library animates it.

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile</title>
<link rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/themes/light.css"
      integrity="sha384-VNjXcWTFgkXi1VXtuRlXBLNB44AvISAfti9WbOPCBCiNPnUpJ6dHx1Y3XmTii9pB"
      crossorigin="anonymous">
<script type="module"
        src="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/shoelace-autoloader.js"
        integrity="sha384-of8LXlkyMCAT14b4mQEBHRclQhowQAA+z328bANMFZBR6em9yjBEmyaeq59nXe/x"
        crossorigin="anonymous"></script>
<link rel="stylesheet" href="./Profile.css">
<style>body { font-family: var(--sl-font-sans); }</style>
</head>
<body>
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./profile.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'profile',
    reconcile,
  });
</script>
</body>
</html>
```

```sh
star-build Profile.sbmx profile
```

```text
./profile.wasm
```

```sh
../serve 8000
```

Type a name, rate it, flip the switch, save. Stop the server and go back up:

```sh
cd ..
```

**Quote an attribute value with spaces in it**, as `label="Your name"` does above: unquoted, a value
ends at the first space. A boolean attribute takes a condition — `disabled={{ len(model.name) == 0 }}`
— or, for a name star does not know as boolean, `?name={{ condition }}` makes it present or absent.

## Your own component library

A component library is **a package of `.sbmx` files**. Its author writes ordinary components and
publishes the repository; you add one line to your `burxt.package` and import its components as if
they were yours. Their props are checked at your call site exactly as a local component's are.

This needs **Burxt 1.5.0 or newer**: star finds where a package sits by asking the compiler
(`burxt where`), and 1.5.0 is the first release that answers.

### The library

A folder with a manifest and a component:

```sh
mkdir cardlib
cd cardlib
```

**`burxt.package`**

```text
name        cardlib
version     0.1.0
```

**`Card.sbmx`**

```sbmx
===style.local
.card  { border: 1px solid #ddd; border-radius: 10px; padding: 1rem 1.25rem; max-width: 18rem; }
.title { display: block; font-weight: 600; margin-bottom: .25rem; }
.price { color: #555; }
===

:props: title: String, price: String
:!props:

:div: class=card
:span: class=title
{{ title }}
:!span:

:span: class=price
{{ price }}
:!span:
:!div:
```

That is the whole library. A library can hold as many components as you like, and a component in it
can use Tailwind's classes or Shoelace's elements: the page that installs it supplies the head tags.

### The app that uses it

Beside it, an app whose manifest names the library:

```sh
cd ..
mkdir shop
cd shop
cp ../star-burxt/examples/app.js ../star-burxt/examples/reconcile.js .
```

**`burxt.package`**

```text
name        shop
version     0.1.0

dependency  cardlib  ../cardlib
```

**`Shop.sbmx`**

```sbmx
===bx
use "std/json.bx";
use "cardlib/Card.sbmx";

class Model { cups: Int }
enum Msg { More }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        More => { return Model { cups: m.cups + 1 }; }
    }
}

pure function price(m: Model) -> String allocates {
    return "$" + to_string(m.cups * 4) + " for " + to_string(m.cups) + " cups";
}

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("cups", json_int(m.cups)));
    return json_render(json_object(f));
}

function from_text(text: String) -> Model {
    let mutable cups: Int = 1;
    match json_parse(text) {
        Error(e) => { }
        Ok(v) => {
            match json_at(v, "cups") {
                None => { }
                Some(x) => { match json_as_int(x) { None => { } Some(n) => { cups = n; } } }
            }
        }
    }
    return Model { cups: cups };
}
===

:props: model: Model
:!props:

# Tea shop

:Card: title=Sencha price={{ price(model) }}
:!Card:

:button: on:click=Msg.More
One more cup
:!button:
```

`use "cardlib/Card.sbmx"` begins with the name the manifest declared, so it is read as a package, not
a folder. Check it and build it:

```sh
star-check Shop.sbmx
star-build Shop.sbmx shop
ls .star/cardlib
```

```text
Shop.sbmx: no problems
./shop.wasm
Card.bx
```

**`.star/` is where a packaged component is generated** — in *your* tree, never inside the package,
because a fetched package is a cache that is replaced the day you change its version. It is build
output: add `.star/` to your `.gitignore`.

**`index.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tea shop</title>
<link rel="stylesheet" href="./Shop.css">
<style>body { font-family: system-ui, sans-serif; margin: 2rem; }</style>
</head>
<body>
<div id="root"></div>

<script type="module">
  import { mount } from './app.js';
  import { reconcile } from './reconcile.js';

  await mount({
    wasm: new URL('./shop.wasm', import.meta.url),
    root: document.getElementById('root'),
    component: 'shop',
    reconcile,
  });
</script>
</body>
</html>
```

```sh
../serve 8000
```

The card is the library's, its style included: `Shop.css` imports the stylesheet star generated for
it.

**Its props are checked where you call it.** Leave one out and the refusal names the component and
what it takes, before anything is built:

**`Forgot.sbmx`**

```sbmx
===bx
use "cardlib/Card.sbmx";

class Model { cups: Int }
enum Msg { Nothing }

pure function update(msg: Msg, m: Model) -> Model { return m; }
===

:props: model: Model
:!props:

:Card: price="$4"
:!Card:
```

```sh
star-check Forgot.sbmx
```

```text
`Card` needs `title`, and this call does not give it. Its props are `title: String, price: String`
```

### Publishing it

Push the library to a git host and tag it. The app then names it by URL and tag instead of by path,
and `burxt fetch` downloads it and writes `burxt.lock`, which you commit:

```
name        shop
version     0.1.0

dependency  cardlib  https://github.com/you/cardlib  v0.1.0
```

```
burxt fetch
```

Nothing else changes: `use "cardlib/Card.sbmx"` is the same line, and `star-build` asks the compiler
where the fetched copy is. A library that uses a UI library says so in its README, and the app puts
that library's tags in its head, as above.

## Where to go now

- **[Your first component](your-first-component.html)** — from an empty folder to a running component,
  if you skipped it.
- **[What's not built yet](../not-done.html)** — the edges of web components that star cannot reach
  yet, named exactly.
- **[How do I…?](../how-do-i.html)** — short answers, including server-rendered pages, where the head
  tags come from `head()` instead of a page you write.

{% endraw %}
