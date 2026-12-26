---
layout: default
title: How do I…?
description: "Short answers to the things you will want next."
---

{% raw %}

# How do I…?

One screen per answer. If you have not done [the tour](guide/01-your-first-component.html), start
there instead.

## …show a number?

Wrap it in `to_string`:

```sbmx
You have {{ to_string(unread) }} messages.
```

Slots put text in the page, so anything that is not already text gets converted. Money too:
`{{ to_string(total) }}`.

## …show a price?

```sbmx
:props: total: Decimal<2>
:!props:

Total: {{ to_string(total) }}
```

`Decimal<2>` is exactly two decimal places, always. See [chapter 5](guide/05-money.html) for what
happens when you multiply one.

## …make a button do something?

```sbmx
:button: on:click=count + 1
increment
:!button:
```

The part after `=` is **the new value**, not code that changes something. `on:click=0` sets it to
zero.

## …read what someone typed?

```sbmx
:input: on:input=name
:!input:
```

## …submit a form?

```sbmx
:form: on:submit=draft

:input: on:input=draft
:!input:

:button: on:click=draft
save
:!button:

:!form:
```

## …show a list?

```sbmx
:for: line in lines key line.id

:li:
{{ line.label }}
:!li:

:!for:
```

Always give `key` something that identifies the item. See
[chapter 4](guide/04-lists-and-choices.html).

## …hide something until it is ready?

```sbmx
:if: ready

:p:
Everything is set.
:!p:

:!if:
```

There is no `else`. Write a second `:if:` for the other case.

## …style a component?

Two sections, and **you have to say which**:

```sbmx
===style.local
.card { border: 1px solid #ddd; padding: 1rem; }
===

===style.global
body { font-family: system-ui; }
===
```

`local` is scoped to this component: `.card` becomes `.card[data-s-page]`, and star stamps that
attribute on the elements it emits. A component you call gets its *own* marker, so your rules stop
at its edge.

`global` is exactly what you wrote.

Neither spelling is shorter than the other, on purpose. There is no default, so nothing leaks
because somebody forgot a word.

Generating writes `Page.css` beside `Page.sbmx`, with an `@import` for each component the page
uses. One `<link>` loads the tree.

## …put a class on an element?

Put it in the head, before any `on:`:

```sbmx
:div: class=card
:!div:

:span: class="tag muted"
draft
:!span:
```

A value with spaces is quoted. A bare name is a boolean attribute — `:input: disabled`.

## …build a link from my data?

Interpolate the value:

```sbmx
:a: href=/posts/{{ to_string(post.id) }}
read more
:!a:
```

The expression inside `{{ }}` is checked like everything else, so a typo is a compile error rather
than a link to a page that does not exist.

## …use more than one piece of state?

Write a `===bx` section. Your state becomes a record, your handlers become messages, and an
`update` function you can read decides what each one does:

```sbmx
===bx
class Item  { id: Int, name: String }
class Model { count: Int, items: [Item] }
enum Msg { Increment, Reset }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Increment => { return Model { count: m.count + 1, items: m.items }; }
        Reset     => { return Model { count: 0, items: m.items }; }
    }
}
===

:props: model: Model
:!props:

:button: on:click=Msg.Increment
more
:!button:
```

## …put a button on each row?

Key the loop, and let the handler use `key`:

```sbmx
:for: todo in model.todos key to_string(todo.id)

:li:

:button: on:click=Msg.Toggle(string_to_int(key, 0))
{{ todo.label }}
:!button:

:!li:

:!for:
```

**`key` is the row's identity, as text.** A DOM attribute is text, so it arrives as a `String` and
you convert — `string_to_int(key, 0)` for a number.

**What you cannot do is name the loop variable in the handler:**

```sbmx
:for: todo in model.todos key to_string(todo.id)

:button: on:click=Msg.Toggle(todo.id)
{{ todo.label }}
:!button:

:!for:
```

```
STAR-E007: this handler names `todo`, which does not exist where handlers run —
a handler is a function of (handler, key, state), and `todo` was bound while
drawing the page. Use `key`
```

`todo` existed while the page was being drawn. By the time somebody clicks, it is gone — so the row
is identified by its key and `update` finds it in the state it is given.

## …split a screen into several components?

Put the component in its own file, import it, and call it as a block.

`Badge.sbmx`:

```sbmx
:props: amount: Int, tone: String
:!props:

:span: class=badge
{{ tone }}: {{ to_string(amount) }}
:!span:
```

`Page.sbmx`:

```sbmx
===bx
use "./Badge.sbmx";

class Model { unread: Int }
enum Msg { Clear }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Clear => { return Model { unread: 0 }; }
    }
}
===

:props: model: Model
:!props:

:Badge: amount={{ model.unread }} tone=unread
:!Badge:
```

Generating `Page.sbmx` generates `Badge.sbmx` too, beside its own source. One command.

**A prop you forget is named**, along with what the component wants:

```
STAR-E017: `Badge` needs `tone`, and this call does not give it.
Its props are `value: Int, tone: String`
```

And the order you write them in does not matter — arguments are passed in the order the component
declares them, so two props of the same type cannot swap by accident.

## …use a component somebody else published?

Two kinds of thing can come from a package, and they have different answers.

**A Burxt library works today, and its author need not have heard of star.** Anyone can publish
ordinary Burxt — money rules, validation, a domain type. Declare it and use it from your `===bx`
section:

```
name        my-app
version     0.1.0

dependency  star   https://github.com/andrecorugda/star-burxt  v0.4.0
dependency  bmx    https://github.com/andrecorugda/bmx         burxt-0.12.1
dependency  mylib  https://github.com/someone/mylib            v1.0.0
```

Then `use "mylib/money.bx";` alongside your other imports, and call what it exports. star passes that
line through to the generated component untouched, so the compiler resolves it the way it resolves any
import — there is no star-specific step and nothing to register.

**A component library is the same shape, one level up.** The author writes ordinary components and
publishes the repository:

```sbmx
:props: label: String
:!props:

:span: class=card
{{ label }}
:!span:
```

You then write `use "mylib/Card.sbmx";` and call `:Card: label={{ model.title }}` exactly as if the
file were yours. Its props are checked at your call site — a missing one is the same **STAR-E017** you
get for a local component, naming the component and what it declares.

What star does with it is worth knowing, because you will see the files. A packaged component is
generated into **`.star/mylib/Card.bx` in your tree**, never inside the fetched package — a package
directory is a cache keyed by the dependency's url and tag, so anything written there is thrown away
the day you bump the version. Add `.star/` to your `.gitignore`; it is build output, like the `.bx`
beside a local `.sbmx`.

> **This one needs Burxt 1.5.0 or newer**, the first release with `burxt where`. star finds the package
> by asking that command, because where a dependency sits on disk is derived from its source and is not
> something star may guess. Every release since has it, including the 1.7.0 this site is tested with:
> `tests/consuming.bx` builds a component library and a consumer as two packages on every CI run.
>
> On an older compiler a package-qualified import is read as a path and refused, and star says which
> of two things went wrong rather than making you guess: *"names a package, and this `burxt` cannot
> resolve one — its usage does not list `burxt where`"* for an old compiler, and the compiler's own
> *"`cardlib` is not a dependency of `my-app`"* when the name is simply undeclared. Those need opposite
> fixes. The Burxt-library half above has no such requirement.
>
> The whole walk, from an empty library to a consumer that builds it, is in
> [Using a UI library](guides/ui-libraries.html#your-own-component-library).

## …see what my document turned into?

```sh
./star-generate page.sbmx page
```

It prints the component. Reading it is encouraged — there is nothing in there you did not write.

## …fetch something?

Two functions. One says what to go and do, the other receives whatever comes back:

```sbmx
===bx
use "std/string.bx";

class Model { items: Int, status: String }
enum Msg { Refresh, Other }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Refresh => { return Model { items: m.items, status: "loading" }; }
        Other   => { return m; }
    }
}

pure function commands(msg: Msg, m: Model) -> [StarCmd] allocates {
    let mutable out: [StarCmd] = [];
    match msg {
        Refresh => { let a: Int = push(out, StarCmd.Fetch(7, "/api/feed")); }
        Other => { }
    }
    return out;
}

pure function arrived(tag: Int, value: String, m: Model) -> Model {
    if tag == 7 { return Model { items: string_to_int(value, 0), status: "ready" }; }
    return m;
}
===
```

**The `7` is yours.** You pick the tags, so nothing has to know the handler numbers star assigns —
and they move when you add a button.

There is no `await`, and you do not need one: the browser is already the event loop. An update says
what the next state is, `commands` says what to go and do about it, and the reply is an ordinary
event. **A failed fetch is still an answer**, delivered with an empty body, so a page cannot get
stuck in `loading` with nothing ever arriving.

You can also `Send` a body, `Request` with any method, `Upload` a file, `Focus` an element, `Select`
text in a field or ask where its `Caret` is, `Copy` to the clipboard, `Store` and `Load` across reloads,
`Go` to a path, change the `Hash`, and `Cancel` anything in flight. Each has an answer below.

## …run something on a timer, or watch for a key?

Say what you want to be listening to, as a function of your state:

```sbmx
===bx
class Model { polling: Bool }

pure function watch(m: Model) -> [StarWatch] allocates {
    let mutable out: [StarWatch] = [];
    if m.polling { let a: Int = push(out, StarWatch.Every(7, 5000)); }
    let b: Int = push(out, StarWatch.Key(9, "Escape"));
    return out;
}
===
```

The driver compares this with what is already running and starts or stops the difference. **So
stopping a timer is a state change** — set `polling` to false and it stops.

There is no `onMounted`, no cleanup function to forget, and no way to leak a listener: what is
running is whatever your current state asks for.

Timers, keys and websockets all arrive at `arrived`, under your tag.

### Polling — `after`

**A tick that should re-fetch needs `after`, and a tick must not be pointed at a fetch's tag.**

```sbmx
===bx
class Model { polling: Bool }

pure function watch(m: Model) -> [StarWatch] allocates {
    let mutable out: [StarWatch] = [];
    if m.polling { let a: Int = push(out, StarWatch.Every(8, 5000)); }   // 8 is the POLL
    return out;
}

// What to do after something arrived. `commands` takes a `Msg`, and a reply is not one.
pure function after(tag: Int, m: Model) -> [StarCmd] allocates {
    let mutable out: [StarCmd] = [];
    if tag == 8 { let a: Int = push(out, StarCmd.Fetch(7, "/api/feed")); }   // 7 is the REPLY
    return out;
}
===
```

**This is here because the example on this site was wrong for as long as the page existed.** It pointed
its timer at the fetch's tag, so every tick arrived at `arrived` with an **empty** body — and
`string_to_int("", 0)` set the items to zero. Measured: 42 before a tick, 0 after. A live feed that
blanked itself every five seconds.

Two rules come out of it. **A tick carries no value**, so anything that parses `value` as a body will
destroy what it had — give the poll its own tag and leave the items alone. And **`after` is the only way
a subscription can ask for anything**, because `commands` is keyed on a `Msg` and nothing that arrives
has one.

## …copy something to the clipboard?

```sbmx
===bx
class Model { code: String, note: String }
enum Msg { Copy }

pure function commands(msg: Msg, m: Model) -> [StarCmd] allocates {
    let mutable out: [StarCmd] = [];
    match msg {
        Copy => { let a: Int = push(out, StarCmd.Copy(4, m.code)); }
    }
    return out;
}

pure function arrived(tag: Int, value: String, m: Model) -> Model {
    if tag == 4 { return Model { code: m.code, note: value }; }
    return m;
}
===
```

What arrives is `copied`, or `refused` when the browser said no — it asks permission on some pages, and
a page served over plain `http` from anywhere but `localhost` has no clipboard at all. The text goes over
exactly, tabs included.

## …take a file somebody picks or drops?

```sbmx
===bx
class Model { name: String, note: String }
enum Msg { Picked(String) }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Picked(value) => {
            let f: StarFile = star_file(value);
            if f.refused { return Model { name: m.name, note: f.name + " is over 2 MB" }; }
            return Model { name: f.name, note: "read " + to_string(f.size) + " bytes" };
        }
    }
}
===

:input: type=file accept=image/* max-bytes=2097152 on:file=Msg.Picked(value)
:!input:

:div: class=drop max-bytes=2097152 on:file=Msg.Picked(value)
Drop an image here.
:!div:
```

`on:file` on an `input type=file` reads what was picked; on anything else it reads what was dropped on
it. Your handler runs **once per file**, and `star_file(value)` gives you its `id`, `name`, `mime`,
`size`, whether it was `refused`, and its `bytes` as base64.

**`max-bytes=` is the largest file you will take, and star will not build without it.** A file over it
is not read: it still arrives, with `refused` true and no bytes, so you can tell the visitor rather than
leave them wondering. And **keep the `id` in your model, not the bytes** — the model crosses into the
page on every event, and a picture in it crosses with it.

### …and upload it, or delete it, with a PUT or a DELETE

```sbmx
===bx
class Model { name: String }
enum Msg { Picked(String), Remove }

pure function commands(msg: Msg, m: Model) -> [StarCmd] allocates {
    let mutable out: [StarCmd] = [];
    match msg {
        Picked(value) => {
            let f: StarFile = star_file(value);
            if !f.refused {
                let a: Int = push(out, StarCmd.Upload(5, StarMethod.Put, "/assets/" + f.name, f.id));
            }
        }
        Remove => {
            let b: Int = push(out, StarCmd.Request(6, StarMethod.Delete, "/assets/" + m.name, ""));
        }
    }
    return out;
}
===
```

`Upload` sends the file **itself** — its raw bytes, under its own content type — by the `id` it arrived
with, so the picture never has to travel back out of your component to be sent. `Request` is any method
with a JSON body, or the empty String for none. The method is `StarMethod` — `Get`, `Post`, `Put`,
`Patch`, `Delete` — an enum, so a method the driver does not send is a compile error rather than a
request that goes out wrong. Both carry your page's CSRF token, exactly as `Send` does: a `DELETE` is a
write even with no body.

## …put the caret somewhere, or find out where it is?

```sbmx
===bx
use "std/string.bx";

class Model { text: String }
enum Msg { Top, Stamp }

pure function commands(msg: Msg, m: Model) -> [StarCmd] allocates {
    let mutable out: [StarCmd] = [];
    match msg {
        Top => { let a: Int = push(out, StarCmd.Select(".ed", 0, 0)); }
        Stamp => { let b: Int = push(out, StarCmd.Caret(8, ".ed")); }
    }
    return out;
}

pure function arrived(tag: Int, value: String, m: Model) -> Model {
    if tag == 8 {
        let at: Int = string_to_int(star_field(value, 0), len(m.text));
        return Model { text: substring(m.text, 0, at) + "[now]" + substring(m.text, at, len(m.text) - at) };
    }
    return m;
}
===
```

`Select(selector, from, to)` focuses the field and selects that range — equal offsets place the caret.
`Caret(tag, selector)` asks where the selection is, and it arrives as `start` and `end` separated by a
tab, which `star_field` reads. Asking is the right shape for "insert at the cursor": the button that was
clicked took the focus, and the field kept its selection.

**Offsets are bytes**, the unit `len` and `substring` count, so you can use them on your text directly.
The browser counts something else (UTF-16), and the driver converts both ways — so an accent earlier in
the line does not move the caret one place late.

## …make a keyboard shortcut?

```sbmx
===bx
class Model { saved: Int }

pure function watch(m: Model) -> [StarWatch] allocates {
    let mutable out: [StarWatch] = [];
    let a: Int = push(out, StarWatch.Claim(1, "", "Mod+s"));
    let b: Int = push(out, StarWatch.Claim(2, ".ed", "Tab"));
    let c: Int = push(out, StarWatch.Key(3, "Mod+Enter"));
    return out;
}
===
```

A spec is **modifiers joined by `+`, then one key**: `Escape`, `Mod+s`, `Mod+Enter`, `Shift+Tab`.
**`Mod` is Cmd on a Mac and Ctrl everywhere else**, which is the one thing your component cannot know.
The modifiers are `Mod`, `Ctrl`, `Alt`, `Shift` and `Meta`; a key is one printable character or a name —
`Enter`, `Tab`, `Escape`, `Backspace`, `Delete`, `Space`, `Plus`, the four `Arrow` keys, `Home`, `End`,
`PageUp`, `PageDown`, `Insert`, `F1` to `F12`. A misspelt spec is refused when you build, not left to
never fire.

A modifier you did not name must be up, so `Tab` is not `Shift+Tab` and `s` is not `Mod+s`.

**`Key` listens; `Claim` takes the key away from the browser.** `Claim(tag, selector, spec)` prevents
the browser's default — so `Mod+s` opens no Save dialog and `Tab` indents instead of leaving the field —
but **only inside what the selector matches**, so Tab still moves between buttons everywhere else. The
empty String means anywhere. A claimed key arrives as the spec, then a tab, then the field's selection as
`start` and `end`, so a key that edits at the caret knows where the caret is.

## …know where the page is?

```sbmx
===bx
class Model { origin: String, hash: String }

pure function watch(m: Model) -> [StarWatch] allocates {
    let mutable out: [StarWatch] = [];
    let a: Int = push(out, StarWatch.Location(9));
    return out;
}

pure function arrived(tag: Int, value: String, m: Model) -> Model {
    if tag == 9 {
        let here: StarLocation = star_location(value);
        return Model { origin: here.origin, hash: here.hash };
    }
    return m;
}
===
```

A `Location` watch answers **once when it starts** — so your component knows where it is on its first
frame — and again whenever the address changes: the back button, a link to `#somewhere`, `StarCmd.Go`,
or `StarCmd.Hash("#share=abc")`, which changes the part after `#` without a reload. `star_location`
gives you `href`, `origin`, `path`, `query` and `hash`, spelt as the browser spells them.

## …drag something, like a splitter?

```sbmx
===bx
use "std/string.bx";

class Model { width: Int }
enum Msg { Drag(String) }

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Drag(value) => {
            let parts: [String] = string_split(value, ",");
            if len(parts) == 3 { return Model { width: string_to_int(parts[1], m.width) }; }
            return m;
        }
    }
}
===

:div: class=splitter role=separator child={} on:track=Msg.Drag(value) :!div:
```

`on:track` delivers `down,x,y`, then `move,x,y` for every frame the pointer moved, then `up,x,y`. The
pointer is captured on `down`, so a fast drag that leaves the splitter keeps arriving. Moves are
coalesced to one per animation frame — your whole view re-renders on each, and the screen cannot show
more than that anyway. Give the element `touch-action: none` in its style, or a finger scrolls the page
instead of dragging.

## …stop polling while the tab is hidden?

```sbmx
===bx
class Model { hidden: Bool }

pure function watch(m: Model) -> [StarWatch] allocates {
    let mutable out: [StarWatch] = [];
    let a: Int = push(out, StarWatch.Visibility(10));
    if !m.hidden { let b: Int = push(out, StarWatch.Every(11, 1500)); }
    return out;
}

pure function arrived(tag: Int, value: String, m: Model) -> Model {
    if tag == 10 { return Model { hidden: value == "hidden" }; }
    return m;
}
===
```

`Visibility` answers `visible` or `hidden` once when it starts and again whenever the tab is shown or
hidden. **The poll stops because the state says so** — a subscription is a function of the state, so
leaving `Every` out of the list while hidden is the whole of stopping it.

## …render on the server?

Give your component a `load`, and its **signature** is what makes it server-only:

```sbmx
===bx
class Model { user: String, unread: Int }

function load(request: String) -> Model touches network, files {
    // …reach a database, read a file, call an API…
    return Model { user: request, unread: 0 };
}
===
```

Generating emits a `page_serve(request) -> String` that returns the whole page with the state
embedded in it, so the browser picks up **the same value** rather than fetching it again:

```html
<div id="root">…your rendered page…</div>
<script type="application/json" id="star-state">{"user":"ada","unread":3}</script>
```

**A view cannot fetch, and that is checked rather than promised.** A view is `pure`, and a `pure`
function may not call anything impure — so this does not compile:

```
error: `pure function view` may not call `db_lookup`, which crosses into C:
a pure function's result must depend only on its arguments.
```

That is the single largest bug class in server-rendered React, refused by the compiler.

**And server code does not reach the browser.** Not by a bundler rule — the client's entry points
never call `load`, so the linker drops it, its string data and the network import it made. Measured:
a password inside `load` is present in the wasm object file and absent from the linked module. It is
checked on every push, with a control that proves the check can find things.

## …use a UI library (Tailwind, Bootstrap, web components)?

You use it the way its own documentation says: **put its tags in your page's `<head>`, and write its
classes and elements in your document.** star does not keep a list of libraries, and nothing has to be
installed into star. Your page's HTML is yours — star never writes it or rewrites it — so a stylesheet
or a script you add there stays exactly as you wrote it. **[Using a UI library](guides/ui-libraries.html)**
builds a complete app with each of Tailwind, Bootstrap and Shoelace; this is the short version.

Three working apps, each a page you can open: `examples/WithTailwind.sbmx`, `WithBootstrap.sbmx` and
`WithShoelace.sbmx`, with their pages beside them (`examples/with-tailwind.html` and so on).

### Tailwind

```html
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5/dist/index.global.js"
        integrity="sha384-t+qLIxS5zM/KF99/doWY+dxTsavdvgayaZt8A9ntLsUjEkiXzYl5M3Ij8zVFPL9j"
        crossorigin="anonymous"></script>
<style type="text/tailwindcss">
  @custom-variant dark (&:where(.dark, .dark *));
</style>
```

```sbmx
:div: class={{ theme(model) }}
    :main: class="min-h-screen bg-slate-50 p-8 dark:bg-slate-900 dark:text-slate-100"
        :div: class="grid grid-cols-1 gap-6 md:grid-cols-3"
            :button: class="rounded-2xl border p-6 hover:border-indigo-300" child=Team on:click=Msg.Choose :!button:
        :!div:
    :!main:
:!div:
```

`theme(model)` returns `"dark"` or `""`, so dark mode is part of your state; the `<style>` line tells
Tailwind to follow that class rather than the operating system. The browser build is for trying things
out — for production, build a stylesheet with the Tailwind CLI over your `.sbmx` files and link it like
any other.

### Bootstrap

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
      integrity="sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX"
      crossorigin="anonymous">
```

```sbmx
:div: class="row g-4"
    :div: class=col-md-7
        :input: type=email class={{ email_class(model) }} value={{ model.email }} on:input=Msg.Email(value) :!input:
        :button: class="btn btn-primary" disabled={{ !valid(model) }} child="Start trial" on:click=Msg.Send :!button:
    :!div:
:!div:
```

`email_class` returns `form-control is-valid` or `form-control is-invalid`, so Bootstrap's validation
colours follow your model. Use Bootstrap's **CSS**: its JavaScript plugins (modal, dropdown, collapse)
open things by adding classes to elements, and the next paint puts back the classes your view wrote.
Show a modal or an alert from your model instead — `:if: model.open`, or a class your view computes.

### Web components — Shoelace, Material Web, Ionic, your own

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/themes/light.css"
      integrity="sha384-VNjXcWTFgkXi1VXtuRlXBLNB44AvISAfti9WbOPCBCiNPnUpJ6dHx1Y3XmTii9pB"
      crossorigin="anonymous">
<script type="module" src="https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/shoelace-autoloader.js"
        integrity="sha384-of8LXlkyMCAT14b4mQEBHRclQhowQAA+z328bANMFZBR6em9yjBEmyaeq59nXe/x"
        crossorigin="anonymous"></script>
```

```sbmx
:sl-input: label="Your name" value={{ model.name }} clearable on:sl-input=Msg.Named(value) :!sl-input:
:sl-rating: value={{ to_string(model.rating) }} on:sl-change=Msg.Rated(value) :!sl-rating:
:sl-button: variant=primary ?loading={{ model.saving }} on:click=Msg.Save
Save
:!sl-button:
:sl-dialog: label=Saved open={{ model.open }} on:sl-after-hide=Msg.Closed
    :p: child="Your profile is saved." :!p:
    :sl-button: slot=footer on:click=Msg.Close
    Close
    :!sl-button:
:!sl-dialog:
```

What you can write:

| | |
|---|---|
| **any custom element** | a lowercase name with a hyphen — `sl-button`, `md-filled-button`, `ion-input`, `my-chart` — which is the HTML standard's own rule. A capitalised name is still a star component, so the two never collide |
| **any attribute** | `variant=primary`, `slot=footer`, `value={{ model.name }}` — passed through as written |
| **its own booleans** | a bare lowercase name, `clearable` or `pill`, is there; `?loading={{ model.saving }}` is there only while the condition is true. HTML's own booleans (`open`, `checked`, `disabled`) already work that way with plain `{{ }}` |
| **children and slots** | text becomes its content (`Save` above, not a paragraph); headings, lists, `:for:` and `:if:` go inside as written; `slot=` places a child |
| **its events** | `on:sl-change`, `on:ionChange`, `on:opened` — the name exactly as the component dispatches it |

**What `value` is**, for a custom element's event — the first of these that is there:

1. `event.detail.checked`, when it is true or false
2. `event.detail.value`
3. the element's `checked`, when it is true or false — a switch or checkbox
4. the element's `value`
5. `event.detail` itself, when it is text, a number or true/false
6. otherwise empty

A number arrives as its digits (`string_to_int(value, 0)`), true and false as `"true"` and `"false"`,
and a list or object as JSON text.

On a custom element any event name is allowed, because the component decides what it fires. On an
ordinary element, a name with a `-`, `:`, `.` or a capital letter is allowed too — that is how you catch
a bubbling `sl-change` on a wrapper — and a plain lowercase name that is not a DOM event, such as
`on:clik`, is still refused as a typo.

Typing into a component is never overwritten by the next paint, and an attribute the component set on
itself (Shoelace reflects `open`, `checked` and its validity markers) stays: star only removes attributes
your view wrote and then stopped writing. The component's shadow DOM is its own; star patches only the
children you wrote.

**If star renders the page on the server** (a component with `load`), put the same tags in your `head`
function — it returns markup for the page's `<head>`:

```sbmx
===bx
pure function head(m: Model) -> [Html] allocates {
    let mutable out: [Html] = [];
    let a: Int = push(out, html_element("link", [html_attr("rel", "stylesheet"),
        html_attr("href", "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css")], []));
    let b: Int = push(out, html_element("script", [html_attr("type", "module"),
        html_attr("src", "https://cdn.jsdelivr.net/npm/@shoelace-style/shoelace@2.20.1/cdn/shoelace-autoloader.js")], []));
    return out;
}
===
```

**One rule that bites with utility classes:** more than one class means **quotes**. `class=card shadow-sm`
is one class and a boolean attribute named `shadow-sm`, and star refuses it (STAR-E026) rather than lose
the class silently.

## …use star as the front end of Laravel, Rails or Django?

Two things, and neither needs your backend to know what star is.

**1. Render the first paint on the server.** `--fragment` builds a native binary: state JSON in on
stdin, that component's HTML out on stdout. Nothing else — no doctype, no head, no script tag,
because your layout already has all three.

```sh
star-generate Poster.sbmx poster --fragment > render.bx
burxt build render.bx -o bin/poster-render
echo '{"status":"idle"}' | bin/poster-render
```

Any backend that can run a subprocess can call it. In Laravel:

```php
$state = ['status' => 'idle'];
$html = Process::input(json_encode($state))->run(base_path('bin/poster-render'))->output();

return view('page', ['state' => $state, 'rendered' => $html]);
```

```
<div id="root">{!! $rendered !!}</div>
<script type="application/json" id="star-state">@json($state)</script>
```

**One value, used twice** — the server renders from it and the page hands the same text to the
browser. That is what makes a hydration mismatch impossible rather than unlikely, and it is checked
on every push: the native binary and the wasm module must produce the **same bytes** from the same
state.

**Without this the page is blank until the wasm arrives** — 54 KB of module plus 28 KB of driver
before the first pixel. That gap is the flash, and it is not reactivity: a plain React or Vue SPA has
exactly the same one. Next, Nuxt and Inertia render first and hydrate after; Alpine avoids it by never
being the thing that produces the HTML.

**2. Put the CSRF token in the page and stop thinking about it.** A `StarCmd.Send` goes out as
`application/json`, asks for JSON back, and carries whatever token the page is holding:

| where you put it | what star sends | who does this |
|---|---|---|
| `<meta name="csrf-token">` | `X-CSRF-TOKEN` | Laravel (`web`), Rails |
| cookie `XSRF-TOKEN` | `X-XSRF-TOKEN` | Laravel Sanctum, Spring |
| cookie `csrftoken` | `X-CSRFToken` | Django |

Anything else — ASP.NET's `RequestVerificationToken`, a bearer token, a tenant id — goes to `mount`:

```js
await mount({ wasm, root, component: 'poster', initial, reconcile,
              headers: { 'Authorization': 'Bearer ' + token },
              credentials: 'include' });   // only when the API is on another origin
```

**The token never reaches your component, and that is deliberate.** It belongs to the session, not to
your state — a component that received one would carry a field about the transport, and then every
component would. The page is already where framework knowledge lives.

## …run a real app in a browser?

Give your component a way to carry its state as text, and the driver does the rest:

```sbmx
===bx
use "std/json.bx";

class Model { count: Int }

pure function to_text(m: Model) -> String allocates {
    let mutable f: [Field] = [];
    let a: Int = push(f, json_field("count", json_int(m.count)));
    return json_render(json_object(f));
}

// Your own fallback for a value that is not there — star does not choose one for you.
function from_text(text: String) -> Model {
    let mutable count: Int = 0;
    match json_parse(text) {
        Error(e) => { }
        Ok(v) => {
            match json_at(v, "count") {
                None => { }
                Some(x) => { match json_as_int(x) { None => { } Some(n) => { count = n; } } }
            }
        }
    }
    return Model { count: count };
}
===
```

Then:

```html
<script type="module">
  import { mount } from './app.js'
  mount({ wasm: 'app.wasm', root: document.getElementById('root'), component: 'app' })
</script>
```

**Why you have to write those two.** Nothing in Burxt holds state between two calls — a function
sees its arguments and nothing else, which is what lets the compiler promise a view reaches nothing.
So the host keeps the model and hands it back, and text is what can cross today.

It is a real cost, and it is the one thing on this page that exists because of a gap rather than a
decision. When the language grows a value the host can hold as-is, these two go away and nothing
else changes.

## …build a page with several screens?

Make the route an `enum`, derive it from the path, and `match` on it:

```sbmx
===bx
use "std/string.bx";

enum Route { Home, Post(Int), Missing }
class Model { route: Route, path: String }
enum Msg { Navigate(String) }

pure function route_of(path: String) -> Route {
    if path == "/" { return Route.Home; }
    if string_starts_with(path, "/posts/") {
        return Route.Post(string_to_int(substring(path, 7, len(path) - 7), 0));
    }
    return Route.Missing;
}

pure function update(msg: Msg, m: Model) -> Model {
    match msg {
        Navigate(to) => { return Model { route: route_of(to), path: to }; }
    }
}
===

:props: model: Model
:!props:

:match: model.route

:case: Home
# Welcome
:!case:

:case: Post(id)
# Post {{ to_string(id) }}
:!case:

:case: Missing
:p:
Nothing at {{ model.path }}
:!p:
:!case:

:!match:
```

Copy `examples/router.js` beside your page. It intercepts in-page links, handles the back button,
and hands the path in.

**Your links are real markup** — `:a: href=/posts/42` — so they work before any JavaScript runs
and the driver only upgrades them.

And because the route is an `enum` matched exhaustively, **adding a screen and forgetting to draw it
fails the build** rather than showing a blank page.

## …find out why it refused something?

Every refusal is listed with its fix on **[When it says no](refusals.html)**.

{% endraw %}
