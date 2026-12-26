---
layout: default
title: When it says no
description: "Every refusal, in plain words, with what to write instead."
---

{% raw %}

# When it says no

star-burxt refuses things. Each refusal is here with what to write instead.

**Nothing on this page is a bug.** A refusal means the problem reached you in a terminal instead of
reaching a user on a screen.

---

## "unknown variable: `nmae`"

A slot or a handler names something that is not there.

```sbmx
Hello {{ nmae }}
```

**Fix:** check the spelling against your `:props:` line. If the value is new, add it there.

---

## "cannot apply `+` to Int and String"

You mixed a number and text.

```sbmx
:button: on:click=count + "one"
increment
:!button:
```

**Fix:** `count + 1`. If you want text, convert first: `to_string(count) + "one"`.

---

## "this multiplication … means rounding it"

You multiplied money and did not say how to round.

```sbmx
:button: on:click=total * 1.5
apply surcharge
:!button:
```

**Fix:** say how — `:props: total: Decimal<2, RoundHalfEven>` — or keep the exact answer with
`Decimal<4>`. [Chapter 5](guide/05-money.html) is about this one.

---

## "`mystery` is not a block this host knows"

You used a block name that is not an element.

```sbmx
:mystery:
:!mystery:
```

**Fix:** use one of these, or check the spelling.

`div` `span` `p` `section` `article` `header` `footer` `nav` `form` `label`
`strong` `em` `h1`–`h6` `ul` `ol` `li` `input` `img` `br` `hr` `button`

Plus `props`, `for` and `if`, which are not elements.

**A web component is declared by its name, not by a list**: any lowercase name with a hyphen —
`sl-button`, `md-filled-button`, `my-chart` — is a custom element, which is the HTML standard's rule.
So the message tells you which part is wrong:

| you wrote | the message says |
|---|---|
| `:sl-Button:` | a custom element's name has no uppercase letters — write `:sl-button:` |
| `:font-face:` | that name is reserved by the HTML standard (SVG and MathML took it first) |
| `:Badeg:` | did you mean `Badge`? — the component this document imports |
| `:Missing:` | a capitalised name is a component, and it needs a `use "./Missing.sbmx";` |

---

## "this document declares no `props` block"

A component has to say what it is given, and the `props` block is that declaration. Without one there
is nothing to render *from*:

```sbmx
# A component with nothing declared

:p: child={to_string(count)}
:!p:
```

**Fix:** put a `props` block first, naming what comes in:

```sbmx
:props: count: Int
:!props:

# Today

:p: child={to_string(count)}
:!p:
```

---

## "`class={…}` is a single-brace value"

Single braces are for `child=`. In any other attribute, write the interpolation you use everywhere
else:

```sbmx
:span: class={{ mark(task.done) }} child={task.label}
:!span:
```

**Why it is refused rather than allowed.** `class={mark(x)}` reaches the compiler as the *text*
`"{mark(x)}"`, and it happens to produce the right class because Burxt interpolates braces inside its
own string literals. It works by accident — and a value holding a literal brace would put
`{mark(x)}` straight into the page with nothing to say so.

---

## "`on:hover` is not an event this host can wire"

**There is no `hover` event.** Hovering is CSS, not something that happens once. So this is refused:

```sbmx
:button: on:hover=Msg.Peek
peek
:!button:
```

and this is the answer:

```sbmx
===style.local
.card:hover { border-color: #333; }
===
```

If a hover has to change your *state* rather than its appearance, the events are `mouseenter` and
`mouseleave`.

Two others get the same treatment, because they are the ones people reach for:

| you wrote | the message says |
|---|---|
| `on:keypress` | use `on:keydown` — `keypress` is deprecated and misses keys |
| `on:mousemove` | use `on:pointermove` — it covers a mouse, a pen and a finger |

For anything else the message lists what is wired, which is most DOM events —
see [Events](blocks.html#on--events).

**A web component's own events are not on that list, and do not need to be.** On a custom element any
event name is accepted, exactly as the component dispatches it — `on:sl-change`, `on:ionChange`,
`on:opened`. On an ordinary element, a name with a `-`, `:`, `.` or a capital letter is accepted too,
for an event that bubbles up from a component inside. What stays refused is a plain lowercase name that
is not a DOM event — `on:clik` on a `button` — because that is a typo, and the message says to put the
`on:` on the component if a component really does fire it.

**star refuses an event it cannot deliver rather than accepting it and doing nothing.** A handler
that never runs is the worst failure a page can have: nothing breaks, nothing is logged, and you
stare at the screen wondering what you got wrong.

---

## "`?loading` decides whether `loading` is there at all, so it takes a condition"

`?name=` is for an attribute that is either there or not — a web component's own boolean, like
Shoelace's `loading` — and it needs the condition that decides:

```sbmx
:sl-button: ?loading=yes
Save
:!sl-button:
```

**Fix:** `?loading={{ model.saving }}`. For an attribute that is always there, write it bare:
`:sl-button: loading`.

---

## "`input` is a void element, so it cannot have a body"

Some elements hold nothing.

```sbmx
:input: on:input=name
type here
:!input:
```

**Fix:** leave the body empty. Put the text in a `label` beside it. This applies to `input`, `img`,
`br` and `hr`.

---

## "`button` takes phrasing content, so it cannot contain a heading"

You put a block-level thing inside a text-level element.

```sbmx
:button: on:click=go
# Click me
:!button:
```

**Fix:** use text. `button`, `label`, `span`, `strong`, `em` and the headings hold text; everything
else holds anything.

This is HTML's rule — a heading inside a button is invalid markup and browsers handle it
unpredictably.

---

## "`key` belongs on a `for`, not on an `if`"

```sbmx
:if: ready key thing.id

:p:
Everything is set.
:!p:

:!if:
```

**Fix:** drop the `key`. A key tells rows apart, and an `if` has one branch with nothing to tell
apart.

---

## "an `on:` handler inside a `for` is not supported yet"

```sbmx
:for: line in lines key line.id
:button: on:click=line.id
remove
:!button:
:!for:
```

This one is a limit rather than a mistake, and it is the only refusal on this page that will
eventually go away.

A handler runs later, on its own, with the component's state. By then `line` no longer exists — it
was only there while the page was being drawn. The framework needs to remember *which row* rather
than *which value*, which is designed and not built.

**Fix, today:** drive the change from the whole list rather than from one row. A button outside the
loop works.

{% endraw %}
