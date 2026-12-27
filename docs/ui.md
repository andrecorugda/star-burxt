---
layout: default
title: star-ui
description: "star-ui: components for star-burxt in the feel of iOS and macOS, copied into your app with one command so the code is yours. star's answer to shadcn/ui."
---

# star-ui

**Components for star, in the feel of iOS and macOS, that you copy into your app and own.** star-ui
is to star-burxt what shadcn/ui is to React: you do not install a component library you cannot
change. One command copies a component into your app, a `.sbmx` and its stylesheet, and from then on
it is your code.

<p class="ui-links">
<a class="lp-btn lp-fire" href="https://andrecorugda.github.io/star-ui/">Open the gallery</a>
<a class="lp-btn lp-ghost dark" href="https://github.com/andrecorugda/star-ui">star-ui on GitHub</a>
</p>

<figure class="ui-shots">
<div class="ui-win"><div class="ui-win-bar" aria-hidden="true"><i></i><i></i><i></i></div><img src="{{ site.baseurl }}/assets/ui/gallery-button-desktop.webp" width="1600" height="1030" loading="lazy" alt="The Button page of the star-ui gallery on a desktop: the component list in a sidebar, and seven button variants, four sizes and a full-width Continue button"></div>
<img class="ui-phone" src="{{ site.baseurl }}/assets/ui/gallery-button-phone.webp" width="585" height="996" loading="lazy" alt="The same Button page on a phone: a back link to Components, a large title, and the buttons wrapped to fit the screen">
<figcaption>The Button page of the gallery, on a desktop and on a phone. The gallery is itself a star app, built from star-ui's components.</figcaption>
</figure>

## In thirty seconds

In a star app, add star-ui to `burxt.package`:

```text
dependency star_ui https://github.com/andrecorugda/star-ui v0.2.0
```

Then build its two commands and add what you need:

```sh
burxt fetch
burxt build "$(burxt where star_ui)/tools/cli.bx" -o star-ui
burxt build "$(burxt where star_ui)/tools/css.bx" -o star-ui-css
./star-ui init
./star-ui add button list sheet
./star-ui-css . -o web/ui.css
```

`init` writes `star-ui.config` and the theme; `add` copies the components you name, with their
styles; `star-ui-css` writes one stylesheet holding the theme, the components and the utilities you
use. `star-ui add` prints the `use` lines to paste into your page, and `./star-ui list` shows every
component and how far star lets each one go today.

## What is in it

| group | components |
|---|---|
| controls | button, segmented control, switch, checkbox, stepper, tabs |
| text | input, textarea, label, search field |
| lists and navigation | list, sidebar (a drawer on a phone), navigation bar, tab bar, navigation menu, breadcrumb, pagination |
| menus | dropdown menu, command menu (⌘K), menu button |
| presentation | sheet, alert dialog, action sheet, toast, tooltip |
| content | card, badge, banner, separator, skeleton, spinner, empty state |
| layout | stack and split, toolbar |

**Two themes, one switch.** `clean`, the default, is the feel of iOS and macOS: the system font,
hairlines one device pixel thin, frosted glass, grouped lists. `neutral` is the shadcn look. Every
theme declares the same tokens, so switching changes no component: `./star-ui theme neutral`. Dark
mode follows the system.

**Phone first.** Touch targets are at least 44 by 44 pixels, a sheet is a bottom sheet on a phone,
text fields are 16px so iOS does not zoom into them, and the compact desktop sizes apply only on a wide
screen with a mouse.

**It does not gatekeep.** star-ui works beside Tailwind, Bootstrap, DaisyUI or any web component on the
same page, and `star-ui-css` never refuses a class it does not know.

## You own the code

A package is code you call and cannot change; a copy is code you can. A button that needs a fourth
state: open `components/ui/Button.sbmx` and change it. The cost is the same as shadcn's: an update to
star-ui does not reach a component you copied. So `star-ui add` will not overwrite a file you changed;
it names every such file and writes nothing until you pass `--overwrite`.

Prefer updates to ownership? Skip `star-ui init` and use star-ui as an ordinary dependency:
`use "star_ui/Button.sbmx";`. You can choose per app.

## What it cannot do yet

Some components wait on star 0.5.0. Today a star component cannot send its own events to your page or
take a body, so a click reaches you through a wrapping `div`, and a sheet or a list is a class on
markup you write around the components. The gallery marks each component **ready**, **wrapper**,
**container** or **classes**, and [star-ui's not-done page](https://github.com/andrecorugda/star-ui/blob/main/docs/not-done.md)
says exactly what each limit is.

<style>
.ui-links { display: flex; gap: .75rem; flex-wrap: wrap; margin: 1.5rem 0 2rem; }
.ui-shots { margin: 0 0 2.5rem; display: grid; grid-template-columns: minmax(0, 1fr) 11rem; gap: 1.25rem; align-items: center; }
.ui-win { border-radius: 12px; overflow: hidden; border: 1px solid var(--hair); background: #f2f2f7; box-shadow: 0 24px 60px -30px rgba(0, 0, 0, .45); }
.ui-win-bar { display: flex; gap: 7px; align-items: center; height: 28px; padding: 0 12px; background: linear-gradient(#eceef3, #e2e5eb); border-bottom: 1px solid #d4d7de; }
.ui-win-bar i { width: 10px; height: 10px; border-radius: 50%; background: #ef6a5e; }
.ui-win-bar i:nth-child(2) { background: #f3bf4f; } .ui-win-bar i:nth-child(3) { background: #5fc454; }
.ui-shots img { display: block; width: 100%; height: auto; margin: 0; }
.ui-phone { border-radius: 26px; border: 6px solid #1d1d1f; box-shadow: 0 24px 60px -30px rgba(0, 0, 0, .55); }
.ui-shots figcaption { grid-column: 1 / -1; font-size: 14px; color: #6e6e73; }
@media (max-width: 640px) {
  .ui-shots { grid-template-columns: 1fr; justify-items: center; }
  .ui-win { display: none; }
  .ui-phone { max-width: 15rem; }
}
</style>
