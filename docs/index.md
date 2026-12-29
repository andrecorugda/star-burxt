---
layout: default
title: star-burxt
description: "Write a page in Markdown. Get a real front-end app. star-burxt turns .sbmx documents into components that render, respond to clicks, hold state, fetch and route."
landing: true
---

<!-- LANDING -->
<!-- The landing: a scene and a game, built in the same shape as burxt-lang.org's. The ember is
     the family's guide (cropped to the flame, so the bare b stays Burxt's alone). Every verdict in
     the game is real output from the tool, captured, and the page says so under it. -->
<div class="lp-hero">
<div class="lp-sparks" aria-hidden="true"><span style="--x:8%;--d:7s;--t:0s;--s:5px"></span><span style="--x:15%;--d:9s;--t:2.5s;--s:3px"></span><span style="--x:22%;--d:6.5s;--t:1s;--s:4px"></span><span style="--x:31%;--d:8s;--t:4s;--s:6px"></span><span style="--x:39%;--d:10s;--t:0.5s;--s:3px"></span><span style="--x:47%;--d:7.5s;--t:3s;--s:5px"></span><span style="--x:55%;--d:9s;--t:1.5s;--s:4px"></span><span style="--x:62%;--d:6s;--t:5s;--s:3px"></span><span style="--x:70%;--d:8.5s;--t:2s;--s:6px"></span><span style="--x:77%;--d:7s;--t:0.8s;--s:4px"></span><span style="--x:84%;--d:9.5s;--t:3.5s;--s:5px"></span><span style="--x:91%;--d:6.8s;--t:1.2s;--s:3px"></span></div>
<div class="lp-marks"><span class="lp-moon" aria-hidden="true"><span class="lp-ember"></span></span><img class="lp-lockup" src="{{ site.baseurl }}/assets/brand/starb_logo_transparent.svg" alt="star-burxt" width="319" height="97"></div>
<p class="lp-eyebrow">A front-end framework where the document is the component</p>
<h1 class="lp-h1">Build a front end<br><span>by writing a&nbsp;document.</span></h1>
<p class="lp-lede">A <code>.sbmx</code> file becomes a component that renders, responds to clicks, holds state, fetches and routes. And it is checked, buttons included, before the page exists.</p>
<p class="lp-cta"><a class="lp-btn lp-fire" href="#play">Play: catch the broken button</a> <a class="lp-btn lp-ghost" href="{{ site.baseurl }}/guide/01-your-first-component.html">Your first component</a></p>
<p class="lp-note">Free and open source · no JavaScript to write · built on Burxt and BMX</p>
<p class="lp-note">Coming from Svelte or Vue? <a href="{{ site.baseurl }}/guides/your-first-component.html">Your first star component</a>, from an empty folder to the browser.</p>
<p class="lp-note">Components ready to copy into your app, in the feel of iOS and macOS: <a href="{{ site.baseurl }}/ui.html">star-ui</a>, star's answer to shadcn/ui.</p>
<p class="lp-note">Works with the UI libraries you already use — Tailwind, Bootstrap, Shoelace and any web component. <a href="{{ site.baseurl }}/guides/ui-libraries.html">How</a></p>
</div>

<!-- THE STORY -->
<!-- Four beats, played as you scroll, in the same shape as burxt-lang.org's story: documents fall into
     a star, and the components it makes go round it. Every fact is in the HTML below; the 3D world
     behind it (assets/starworld.js, styled by assets/starworld.css) is decoration, and the CSS picture
     in each beat is what a reader sees without JavaScript, without WebGL, with motion reduced, or with
     Save-Data.

     What each beat rests on, captured 2026-12-29 with Burxt 1.7.0 and star-check built from
     examples/check.bx, both at caac0ef and with the working tree of that day, which agreed on every
     line quoted here:
     - Counter.sbmx (the document shown): `Counter.sbmx: no problems`.
     - the same document with `cuont` in the slot, and again with `cuont` in the handler: both
       `error: unknown variable: cuont`.
     - examples/App.sbmx with its `Missing` case taken out: the `match` line quoted.
     - examples/Page.sbmx with the badge's amount bound to model.name, which is text: refused with "`amount`
       (argument 1) must be Int, but it has type String". The NAME of the call differs between the two
       builds (`badge` at caac0ef, `badge_part` in the working tree), so the page quotes only the part
       both printed.
     - "a button reaches the page as a number, and one listener handles all of them":
       guide/06-putting-it-on-a-page.md. The libraries: guides/ui-libraries.md. -->
<div class="sw-load" hidden><link rel="stylesheet" href="{{ site.baseurl }}/assets/starworld.css?v={{ site.time | date: "%s" }}"></div>
{% raw %}
<section class="sw-story" aria-label="What star-burxt does, in four scenes">

<div class="sw-shot" data-world="collapse" data-shot>
<div class="sw-pic sw2" aria-hidden="true"><span class="sw2-disk"></span><i class="sw2-doc s1"></i><i class="sw2-doc s2"></i><i class="sw2-doc s3"></i><i class="sw2-doc s4"></i><span class="sw2-star"></span></div>
<div class="sw-words">
<p class="sw-line">A front end, written as documents.</p>
<h2 class="sw-big">Each one becomes a&nbsp;component.</h2>
<p class="sw-sub">A <code>.sbmx</code> file is markup and the logic that goes with it, in one file.
star-burxt turns it into a component that renders, responds to clicks, holds state, fetches and
routes.</p>
<p class="sw-sub">No build config and no JavaScript to write. And <strong>every document is checked,
buttons included</strong>, before the page exists. Scroll on and watch one.</p>
</div>
</div>

<div class="sw-shot" data-world="born" data-shot>
<div class="sw-pic sw2" aria-hidden="true"><span class="sw2-star small"></span><span class="sw2-planet"></span><i class="sw2-card"><b>Counter</b><em>The count is 1.</em><u>increment</u></i></div>
<div class="sw-words">
<p class="sw-line">One document, one component.</p>
<h2 class="sw-big">The count is 0. Click.&nbsp;1.</h2>
<div class="sw-pair">
<pre class="sw-doc">:props: count: Int
:!props:

# Counter

The count is {{ to_string(count) }}.

:button: on:click=count + 1
increment
:!button:</pre>
<div class="sw-page"><p class="sw-page-h">Counter</p><p>The count is <strong>0</strong>.</p><span class="sw-btn">increment</span></div>
</div>
<p class="sw-sub"><code>on:click=count + 1</code> is the whole handler: an expression that gives the
next count. Nothing executable goes into your markup. A button reaches the page as a number, and one
listener handles all of them.</p>
<pre class="sw-term is-ok">Counter.sbmx: no problems</pre>
</div>
</div>

<div class="sw-shot" data-world="refused" data-shot>
<div class="sw-pic sw2" aria-hidden="true"><span class="sw2-star"></span><span class="sw2-shell"></span><i class="sw2-doc big"><b class="sw2-bad">cuont</b></i><b class="sw2-stop">✕</b></div>
<div class="sw-words">
<p class="sw-line">Misspell one name?</p>
<h2 class="sw-big">Turned back before the page&nbsp;exists.</h2>
<pre class="sw-doc">:props: count: Int
:!props:

# Counter

The count is {{ to_string(<mark>cuont</mark>) }}.</pre>
<pre class="sw-term is-bad">error: unknown variable: cuont</pre>
<p class="sw-sub">A slot or a handler that names something that is not there is refused, with the
name it could not find. Make the same slip inside the button, <code>on:click=cuont + 1</code>, and it
is refused the same way, <strong>before anyone has clicked it</strong>.</p>
<p class="sw-fine">Both are the first line of real output from <code>star check</code>, which printed
<code>error: unknown variable: cuont</code> for the slot and for the button.
<a href="refusals.html">Every refusal, and what to write instead →</a></p>
</div>
</div>

<div class="sw-shot" data-world="orbit" data-shot>
<div class="sw-pic sw2" aria-hidden="true"><span class="sw2-orbit o1"></span><span class="sw2-orbit o2"></span><span class="sw2-orbit o3"></span><span class="sw2-star small"></span><i class="sw2-moon m1"></i><i class="sw2-moon m2"></i><i class="sw2-moon m3"></i><i class="sw2-moon m4"></i><i class="sw2-moon m5"></i><i class="sw2-moon bad"></i><b class="sw2-stop far">✕</b></div>
<div class="sw-words">
<p class="sw-line">Components make an app.</p>
<h2 class="sw-big">Each one checked where it&nbsp;joins.</h2>
<p class="sw-sub">A page brings in another component with <code>use</code> and gives it values in
one line:</p>
<pre class="sw-doc">:Badge: amount={{ model.unread }} tone=unread
:!Badge:</pre>
<p class="sw-sub">Hand it text where it asks for a number and the call is refused:
<code>`amount` (argument 1) must be Int, but it has type String</code>. Forget a screen in a router
and the build fails:</p>
<pre class="sw-term is-bad">error: this `match` on `Route` does not handle `Missing`. Every variant must be handled — that is what makes adding a variant later a compile error instead of a silent fall-through.</pre>
<p class="sw-sub">Bring the UI library you already use. <strong>Tailwind, Bootstrap, Shoelace and
any web component work</strong>: a class is an attribute value like any other, and
<code>:sl-button:</code> is an element like any other. <a href="guides/ui-libraries.html">Using a UI
library →</a></p>
<p class="sw-fine">Underneath are <a href="https://burxt-lang.org">Burxt</a>, the language that
checks it all, and <a href="https://bmx.burxt-lang.org">BMX</a>, the document format.</p>
</div>
</div>

</section>
{% endraw %}
<script>
/* The story's words arrive as each beat comes into view. The page holds every beat finished; this
   cues a beat (its first frame) only where it can also play it, so without JavaScript, or with
   motion reduced, every word is simply there. */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var shots = document.querySelectorAll('.sw-story [data-shot]');
  shots.forEach(function (s) { s.classList.add('cued'); });
  var io = new IntersectionObserver(function (seen) {
    seen.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      requestAnimationFrame(function () { e.target.classList.add('rolling'); });
    });
  }, { threshold: 0.2 });
  shots.forEach(function (s) { io.observe(s); });
})();
/* The star world. A three.js scene drawn in the family's hand sits behind the story and the camera
   moves through it as you scroll. It is only decoration: every word and document stays in the HTML.
   It loads only when the story comes near, only with WebGL, never with motion reduced, never with
   Save-Data, and not on a small screen without WebGL2. Anything else keeps the CSS pictures. */
(function () {
  if (!('IntersectionObserver' in window) || !window.matchMedia) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var probe = document.createElement('canvas'), gl2 = null, gl = null;
  try { gl2 = probe.getContext('webgl2'); gl = gl2 || probe.getContext('webgl'); } catch (e) { return; }
  if (!gl) return;
  if (!gl2 && matchMedia('(max-width: 700px)').matches) return;
  var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  var story = document.querySelector('.sw-story');
  if (!story) return;
  var io = new IntersectionObserver(function (seen) {
    if (!seen[0].isIntersecting) return;
    io.disconnect();
    import('{{ site.baseurl }}/assets/starworld.js?v={{ site.time | date: "%s" }}')
      .then(function (m) { m.start(); })
      .catch(function (e) { if (window.console) console.warn('star world not started:', e); });
  }, { rootMargin: '600px 0px' });
  io.observe(story);
})();
</script>

<section class="lp-cinema" aria-labelledby="try-now">
<div class="lp-cinema-in">
<div class="lp-cinema-copy">
<h2 id="try-now" class="lp-try" data-type="Try it now.">Try it now.</h2>
<p class="lp-cinema-lede">Write a component and run it in your browser. star checks every keystroke, buttons included. Nothing to install.</p>
<a class="lp-btn lp-fire big" href="https://play.burxt-lang.org">Open the playground</a>
<p class="lp-cinema-proof">Even this playground is <strong>a star-burxt app</strong>: its page is written in <code>.sbmx</code> documents and compiled to WebAssembly, and its server is Burxt. No Node, no React, no JavaScript framework.</p>
</div>
<div class="lp-cinema-shot">
<div class="lp-win">
<div class="lp-win-bar" aria-hidden="true"><i></i><i></i><i></i></div>
<img src="{{ site.baseurl }}/assets/playground.webp" width="1600" height="950" loading="lazy" alt="The Burxt playground running a star component: a greeting saying Hello, world, and two buttons, with no problems reported">
</div>
</div>
</div>
</section>
<script>
/* "Try it now." types itself when the band first comes into view. The full text is in the HTML, so
   a reader without JavaScript, or who asked for less motion, simply sees it. */
(function () {
  var h = document.querySelector('.lp-try');
  if (!h || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var text = h.getAttribute('data-type');
  h.setAttribute('aria-label', text);
  h.classList.add('typed-js');
  h.innerHTML = '<span class="typed-text" aria-hidden="true"></span><span class="caret" aria-hidden="true"></span>';
  var out = h.querySelector('.typed-text');
  var io = new IntersectionObserver(function (seen) {
    if (!seen[0].isIntersecting) return;
    io.disconnect();
    var i = 0;
    (function next() {
      out.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(next, text[i - 1] === ' ' ? 180 : 110);
      else h.classList.add('typed-done');
    })();
  }, { threshold: 0.5 });
  io.observe(h);
})();
</script>

<div class="lp-band" id="play">
<p class="lp-kicker">60-second game</p>
<h2 class="lp-title">Catch the broken button</h2>
<p class="lp-intro">An AI agent edited a component five times. Each edit <strong>looks like a one-line change</strong>. Ship or stop each one, then see what <code>star check</code> said.</p>
<div class="lp-game" data-lp-game>
<div class="lp-top"><span class="lp-pips" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="lp-score" aria-live="polite">Round 1 of 5</span></div>
<div class="lp-body">
<div class="lp-host"><span class="lp-ember small" aria-hidden="true"></span><p class="lp-bubble" aria-live="polite"></p></div>
<div class="lp-card"><div class="lp-cardhead"><span data-file></span><span class="lp-okay">✓ one-line change</span></div><pre class="lp-doc" data-doc></pre></div>
<p class="lp-choose"><button type="button" class="lp-btn lp-ghost dark" data-pick="yes">Ship it</button> <button type="button" class="lp-btn lp-stop" data-pick="no">Stop it</button></p>
<div class="lp-reveal" hidden><p class="lp-said"><code>star check</code> said:</p><pre class="lp-term" data-said></pre><p class="lp-why" data-why></p><button type="button" class="lp-btn lp-blue" data-next>Next →</button></div>
</div>
<div class="lp-end" hidden><span class="lp-ember big" aria-hidden="true"></span><p class="lp-final" data-final></p><p class="lp-endsub">star check stopped all four broken components and passed the safe one, before a browser ever saw them.</p>
<p class="lp-cta"><a class="lp-btn lp-blue" href="#every-example">See it running</a> <a class="lp-btn lp-ghost dark" href="{{ site.baseurl }}/guide/01-your-first-component.html">Your first component</a> <button type="button" class="lp-btn lp-ghost dark" data-again>Play again</button></p></div>
<p class="lp-fine">Every verdict is the first line of real output from star check, captured. Nothing compiles in your browser here.</p>
</div>
</div>
{% raw %}
<script type="application/json" id="lp-rounds">[{"task": "Say the count in words.", "file": "Counter.sbmx", "answer": "no", "doc": ":props: count: Int\n:!props:\n\n# Counter\n\nThe count is {{ to_string(cuont) }}.", "said": "error: unknown variable: cuont", "why": "A typo inside a slot. Most frameworks render an empty gap and ship it."}, {"task": "Make the button add one.", "file": "Counter.sbmx", "answer": "no", "doc": ":button: on:click=count + \"one\"\nincrement\n:!button:", "said": "error: type error: cannot apply `+` to Int and String", "why": "The handler adds a word to a number. Elsewhere you find out when someone clicks it."}, {"task": "Add a surcharge button.", "file": "Receipt.sbmx", "answer": "no", "doc": ":props: total: Decimal<2>\n:!props:\n\n:button: on:click=total * 1.5\napply surcharge\n:!button:", "said": "error: this multiplication of Decimal<2> by Decimal<2> has an exact product with 4 decimal places, and reaching Decimal<2> means rounding it. Say how — Decimal<2, RoundHalfEven> — or take the exact answer with Decimal<4>.", "why": "Money rounded without saying how, inside a click handler. Nobody else checks this."}, {"task": "Relabel the button \"add one\".", "file": "Counter.sbmx", "answer": "yes", "doc": ":button: on:click=count + 1\nadd one\n:!button:", "said": "r4.sbmx: no problems", "why": "A safe change. star check says so, and you can ship it without reading the rest."}, {"task": "Show a note when nothing is counted.", "file": "Counter.sbmx", "answer": "no", "doc": ":if: count == \"0\"\nNothing counted yet.\n:!if:", "said": "error: type error: cannot compare Int and String — the types must match exactly", "why": "The number was compared with text, so the note would never appear. No error, no note."}]</script>
<script>
(function () {
  var data = document.getElementById('lp-rounds');
  var game = document.querySelector('[data-lp-game]');
  if (!data || !game) return;
  var R = JSON.parse(data.textContent), q = function (s) { return game.querySelector(s); };
  var i = 0, right = 0, pips = game.querySelectorAll('.lp-pips i');
  function show() {
    var r = R[i];
    q('.lp-host .lp-bubble').innerHTML = 'The agent was asked: <strong></strong>';
    q('.lp-host .lp-bubble strong').textContent = r.task;
    q('[data-file]').textContent = r.file;
    q('[data-doc]').textContent = r.doc;
    q('.lp-score').textContent = 'Round ' + (i + 1) + ' of ' + R.length;
    q('.lp-choose').hidden = false; q('.lp-reveal').hidden = true;
    game.classList.remove('was-right', 'was-wrong');
  }
  function pick(c) {
    var r = R[i], ok = c === r.answer;
    if (ok) right++;
    pips[i].className = ok ? 'hit' : 'miss';
    game.classList.add(ok ? 'was-right' : 'was-wrong');
    q('.lp-host .lp-bubble').textContent = ok
      ? (r.answer === 'no' ? 'Caught it! The tool agrees.' : 'Right: that one was fine.')
      : (r.answer === 'no' ? 'That one got past you. The tool stopped it.' : 'That one was fine. The tool passed it.');
    q('[data-said]').textContent = r.said;
    q('[data-why]').textContent = r.why;
    q('[data-next]').textContent = i + 1 < R.length ? 'Next →' : 'See your score →';
    q('.lp-choose').hidden = true; q('.lp-reveal').hidden = false;
  }
  game.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () { pick(b.getAttribute('data-pick')); });
  });
  q('[data-next]').addEventListener('click', function () {
    i++;
    if (i < R.length) { show(); return; }
    q('.lp-body').hidden = true; q('.lp-end').hidden = false;
    game.classList.remove('was-right', 'was-wrong');
    q('.lp-score').textContent = 'Done';
    q('[data-final]').textContent = right === R.length ? 'You caught all ' + R.length + '.' : 'You got ' + right + ' of ' + R.length + ' right.';
  });
  q('[data-again]').addEventListener('click', function () {
    i = 0; right = 0; pips.forEach(function (p) { p.className = ''; });
    q('.lp-body').hidden = false; q('.lp-end').hidden = true; show();
  });
  show();
})();
</script>
{% endraw %}
<!-- /LANDING -->

{% raw %}


star-burxt turns a `.sbmx` file into a working component — one that renders, responds to clicks,
holds state, fetches, and routes.

A component is markup, and the logic that goes with it, in one file:

```sbmx
:props: count: Int
:!props:

# Counter

The count is {{ to_string(count) }}.

:button: on:click=count + 1
increment
:!button:
```

You get this:

No build config. No component library. No JavaScript to write. **The document *is* the component.**

{% endraw %}
{% include showcase.html %}

<h2 id="every-example">Twenty-one of these, all running</h2>

<p class="showcase-note">Every example in the repository, captured in a browser beside the markup that made it.
Drag the strip, or pick one.</p>

{% include gallery.html %}
{% raw %}

For anything past a counter, a component has two halves — the markup, and a `===bx` section holding
your own Burxt:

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

# Counter

The count is {{ to_string(model.count) }}.

:button: on:click=Msg.Increment
increment
:!button:
```

`on:click=Msg.Increment` names a **message**, and your `update` decides what it does. That's one
function you can read, test, and diff — not a closure that re-runs.

## What a component can do

| You write | You get |
|---|---|
| `# Heading` and paragraphs | headings and paragraphs, as in any Markdown |
| `{{ total }}` | your data, in the page |
| `:props: model: Model` | what the component is given |
| `:button: on:click=Msg.Add` | a button, and your `update` decides what it does |
| `:for: item in items key item.id` | a row per item, each with its own buttons |
| `:match: model.route` | a screen per route — **forget one and the build fails** |
| `:if: ready` / `:else:` | a section that appears when it should |
| `:Badge: amount={{ n }}` | another component, imported with `use` |
| `:span: child={total} :!span:` | a leaf on one line, body and all |
| `===style.local` | CSS scoped to this component, with no default |
| `commands` and `watch` | fetching, timers, websockets — without `await` |
| `load` | server rendering, and server code that **cannot** reach the browser |

That is the whole idea. If you can write a document, you can write an app.

## Start with the tour

**[Your first component →](guide/01-your-first-component.html)**

Six short chapters. By the end you will have built a counter, a form, a list, and a price table, and
put them on a real page.

## The one thing that will surprise you

**star-burxt reads your buttons.**

Most frameworks treat what happens on a click as your business — it is a function, it runs, and if
it is wrong you find out when a user finds out. Here, a click is checked before the page exists.

Misspell something:

```sbmx
The total is {{ toatl }}
```

```
unknown variable: toatl
```

Try to add a word to a number:

```sbmx
:button: on:click=count + "one"
increment
:!button:
```

```
cannot apply `+` to Int and String
```

Round money without saying how:

```sbmx
:button: on:click=total * 1.5
apply surcharge
:!button:
```

<figure class="shot">
  <img src="assets/examples/money-refused.png"
       alt="A receipt document on the left, and on the right the checker refusing the multiplication in its on:click handler">
  <figcaption>That last one is the interesting case, and it has
  <a href="guide/05-money.html">its own chapter</a>.</figcaption>
</figure>

You do not have to know why this works to use it. If you would like to,
[Burxt](https://burxt-lang.org) is the language underneath and the explanation lives there.

## Where to go

- **[Your first component](guide/01-your-first-component.html)** — start here, it takes ten minutes
- **[Your first star component](guides/your-first-component.html)** — the fast road, for anyone who
  has written a Svelte or Vue component: an empty folder to a running app, a child component, a UI library
- **[Using a UI library](guides/ui-libraries.html)** — Tailwind, Bootstrap, Shoelace, and component
  libraries installed as packages
- **[Set up](install.html)** — what to install before chapter one
- **[How do I…?](how-do-i.html)** — short answers to common tasks
- **[When it says no](refusals.html)** — every refusal, and what to write instead

{% endraw %}
