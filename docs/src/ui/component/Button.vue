<!-- Every button on the site, and every link that looks like one: all are UI
     SDK's Button, so they behave the same and agents can press them. Heights
     are fixed and text is centered by layout, so neighbors always line up. -->
<script lang="ts">
export type ButtonVariant = "primary" | "outline" | "soft" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

// Flat and exact: one fill, a hairline edge, no shadows. The character is
// in the press, a quick 97% squeeze on a fast ease-out; none if motion is off.
const BASE =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border whitespace-nowrap transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink motion-safe:active:scale-[0.97] data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-primary text-on-primary hover:bg-primary/90",
  outline:
    "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900",
  soft: "border-transparent bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800",
  ghost: "border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-900",
};

// Height, side padding and weight; with an icon first, the left side tightens.
const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm font-medium has-[>svg:first-child]:pl-2",
  md: "h-10 px-4 font-medium has-[>svg:first-child]:pl-3",
  lg: "h-12 px-6 font-semibold has-[>svg:first-child]:pl-5",
};

// An icon-only button is a circle of the same height.
const ICON_SIZES: Record<ButtonSize, string> = {
  sm: "size-8",
  md: "size-10",
  lg: "size-12",
};

type ButtonClassInput = {
  variant: ButtonVariant;
  size: ButtonSize;
  iconOnly: boolean;
};

// The classes for one kind of button, also for triggers UI SDK renders itself.
export function buttonClass({
  variant,
  size,
  iconOnly,
}: ButtonClassInput): string {
  if (iconOnly) {
    return `${BASE} ${VARIANTS[variant]} ${ICON_SIZES[size]}`;
  }
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]}`;
}
</script>

<script setup lang="ts">
import { Button as SdkButton } from "@ui-sdk/vue/button";
import { computed } from "vue";

type ButtonInput = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  to?: string; // a page on this site
  href?: string; // a page somewhere else
};

const props = withDefaults(defineProps<ButtonInput>(), {
  variant: "outline",
  size: "md",
  iconOnly: false,
  to: undefined,
  href: undefined,
});

const classes = computed((): string => {
  return buttonClass({
    variant: props.variant,
    size: props.size,
    iconOnly: props.iconOnly,
  });
});
</script>

<!-- Links follow UI SDK's Button docs: a router link in its custom form, so a
     disabled button can't navigate; an outside link as a plain <a>. -->
<template>
  <SdkButton :class="classes">
    <template v-if="to" #render="{ props: part }">
      <RouterLink v-slot="{ href: path, navigate }" :to="to" custom>
        <a v-bind="part" :href="path" @click="navigate"><slot /></a>
      </RouterLink>
    </template>
    <template v-else-if="href" #render="{ props: part }">
      <a v-bind="part" :href="href"><slot /></a>
    </template>
    <template v-else #default>
      <slot />
    </template>
  </SdkButton>
</template>
