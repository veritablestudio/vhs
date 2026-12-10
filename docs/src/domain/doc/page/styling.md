---
title: Styling
description: Tailwind, your colors, and your own components on UI SDK.
group: Build
order: 9
---

# Styling

VHS apps are styled with [Tailwind](https://tailwindcss.com). Components like
buttons, menus and dialogs come from [UI SDK](https://ui-sdk.dev), which handles
the behavior: focus, keyboard, screen readers. You decide how they look.

## ui.css

```css
/* src/ui/ui.css */
@import "@veritable/vhs/ui.css";

@theme {
  --color-primary: #4d8bff;
  --color-on-primary: #000000;
}
```

VHS's `ui.css` sets up Tailwind, gives anything you can press a pointer
cursor, and colors code blocks for dark mode. Your `@theme` adds your colors
and fonts.

## Your own components

UI SDK's components come unstyled. Wrap each one you use in
`src/ui/component/`, style it once, and use your version everywhere:

```vue
<!-- src/ui/component/Button.vue -->
<script setup lang="ts">
import { Button as SdkButton } from "@ui-sdk/vue/button";
</script>

<template>
  <SdkButton
    class="inline-flex h-10 items-center rounded-full bg-primary px-4 font-medium text-on-primary hover:bg-primary/90 data-[disabled]:opacity-50"
  >
    <slot />
  </SdkButton>
</template>
```

States show up as `data-` attributes, like `data-disabled` and `data-open`,
so Tailwind styles them with `data-[disabled]:` and `data-[open]:`.

## Links that look like buttons

A link that looks like a button is still a link. UI SDK's `Button` renders
your own element through its `render` slot, so it keeps the button's look and
stays a real `<a>`:

```vue
<SdkButton>
  <template #render="{ props }">
    <RouterLink v-slot="{ href, navigate }" :to="to" custom>
      <a v-bind="props" :href="href" @click="navigate"><slot /></a>
    </RouterLink>
  </template>
</SdkButton>
```

These docs use this: one `Button.vue` for buttons, page links and links to
other sites.

## Dark mode

Tailwind's `dark:` works once you add a variant for it in `ui.css`:

```css
@custom-variant dark (&:where(.dark, .dark *));
```

Then put the `dark` class on `<html>` when the reader wants it.

## Under the hood

Styles live in your app, not in VHS, so there's no theme to override and no
VHS styling to fight. VHS only adds what every app needs: Tailwind, the
pointer cursor, and readable code blocks.
