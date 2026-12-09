<!-- The page a fresh VHS app opens on, until you write your own. -->
<script setup lang="ts">
// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { vhsVersion } from "virtual:vhs/web";
</script>

<template>
  <main class="welcome">
    <svg
      class="tape"
      viewBox="0 0 400 216"
      role="img"
      aria-label="A VHS tape, its reels turning"
    >
      <defs>
        <linearGradient id="vhs-shell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#262422" />
          <stop offset="1" stop-color="#141312" />
        </linearGradient>
        <pattern
          id="vhs-grain"
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
        >
          <rect width="1.5" height="1.5" fill="#ffffff" opacity="0.035" />
        </pattern>
        <linearGradient id="vhs-glare" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff" stop-opacity="0.18" />
          <stop offset="0.5" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
        <clipPath id="vhs-left">
          <path
            d="M 44 66 H 130 Q 136 66 136 72 V 176 Q 136 182 130 182 H 44 Q 28 124 44 66 Z"
          />
        </clipPath>
        <clipPath id="vhs-right">
          <path
            d="M 356 66 H 270 Q 264 66 264 72 V 176 Q 264 182 270 182 H 356 Q 372 124 356 66 Z"
          />
        </clipPath>
      </defs>

      <rect class="shell" x="8" y="8" width="384" height="200" rx="7" />
      <rect class="grain" x="8" y="38" width="384" height="170" rx="7" />

      <rect class="lid" x="8" y="8" width="384" height="30" rx="7" />
      <path class="lid-edge" d="M 12 38 H 388" />
      <rect class="notch" x="192" y="8" width="16" height="5" rx="1" />
      <text class="engraving" x="374" y="29" text-anchor="end">VHS</text>

      <g clip-path="url(#vhs-left)">
        <rect class="dark" x="20" y="60" width="130" height="130" />
        <circle class="pack full" cx="124" cy="124" r="40" />
        <g class="reel" style="transform-origin: 124px 124px">
          <circle class="hub" cx="124" cy="124" r="20" />
          <circle class="core" cx="124" cy="124" r="9" />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(0 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(45 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(90 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(135 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(180 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(225 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(270 124 124)"
          />
          <rect
            x="122.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(315 124 124)"
          />
        </g>
        <rect class="glare" x="20" y="60" width="130" height="130" />
      </g>
      <path
        class="window-rim"
        d="M 44 66 H 130 Q 136 66 136 72 V 176 Q 136 182 130 182 H 44 Q 28 124 44 66 Z"
      />

      <g clip-path="url(#vhs-right)">
        <rect class="dark" x="250" y="60" width="130" height="130" />
        <circle class="pack full" cx="276" cy="124" r="84" />
        <circle class="ring" cx="276" cy="124" r="30" />
        <circle class="ring" cx="276" cy="124" r="37" />
        <circle class="ring" cx="276" cy="124" r="44" />
        <circle class="ring" cx="276" cy="124" r="51" />
        <circle class="ring" cx="276" cy="124" r="58" />
        <circle class="ring" cx="276" cy="124" r="65" />
        <circle class="ring" cx="276" cy="124" r="72" />
        <g class="reel" style="transform-origin: 276px 124px">
          <circle class="hub" cx="276" cy="124" r="20" />
          <circle class="core" cx="276" cy="124" r="9" />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(0 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(45 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(90 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(135 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(180 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(225 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(270 276 124)"
          />
          <rect
            x="274.4"
            y="109"
            width="3.2"
            height="6"
            rx="1"
            transform="rotate(315 276 124)"
          />
        </g>
        <rect class="glare" x="250" y="60" width="130" height="130" />
      </g>
      <path
        class="window-rim"
        d="M 356 66 H 270 Q 264 66 264 72 V 176 Q 264 182 270 182 H 356 Q 372 124 356 66 Z"
      />

      <rect class="panel" x="148" y="58" width="104" height="132" rx="5" />
      <rect class="label" x="154" y="64" width="92" height="120" rx="2" />
      <path
        class="rule"
        d="M 162 86 H 238 M 162 102 H 238 M 162 118 H 238 M 162 134 H 238 M 162 150 H 238 M 162 166 H 238"
      />
      <text class="handwriting" x="200" y="98" text-anchor="middle">
        v{{ vhsVersion }}
      </text>
    </svg>

    <h1 class="title">VHS</h1>
    <p class="tagline">A framework for realtime web and iOS apps.</p>

    <ul class="stack">
      <li><span class="dot vue"></span>Vue</li>
      <li><span class="dot hono"></span>Hono</li>
      <li><span class="dot swift"></span>Swift</li>
      <li><span class="dot cloudflare"></span>Cloudflare</li>
    </ul>

    <p class="hint">
      This page is <code>&lt;Welcome /&gt;</code>. Replace it with your own.
    </p>
  </main>
</template>

<style scoped>
.welcome {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
  background: #fafaf9;
  color: #1c1917;
  font-family:
    ui-sans-serif,
    system-ui,
    -apple-system,
    "Segoe UI",
    Roboto,
    sans-serif;
  text-align: center;
}

.tape {
  width: min(400px, 86vw);
  height: auto;
  margin-bottom: 1rem;
  filter: drop-shadow(0 22px 28px rgb(28 25 23 / 0.22))
    drop-shadow(0 4px 6px rgb(28 25 23 / 0.18));
}

.shell {
  fill: url(#vhs-shell);
}

.grain {
  fill: url(#vhs-grain);
}

.lid {
  fill: #201e1c;
}

.lid-edge {
  stroke: #0b0a0a;
  stroke-width: 1.5;
}

.notch {
  fill: #0b0a0a;
}

.engraving {
  font-family: "Helvetica Neue", Arial, sans-serif;
  font-size: 14px;
  font-style: italic;
  font-weight: 900;
  letter-spacing: 0.04em;
  fill: #34302d;
  stroke: rgb(255 255 255 / 0.1);
  stroke-width: 0.4;
}

.dark {
  fill: #0c0b0b;
}

.pack {
  fill: #2b2522;
}

.pack.full {
  fill: #121010;
}

.ring {
  fill: none;
  stroke: rgb(255 255 255 / 0.05);
}

.hub {
  fill: #e9e6e0;
  stroke: rgb(0 0 0 / 0.25);
}

.core {
  fill: #b9b5ae;
}

.reel rect {
  fill: #8e8a84;
}

.glare {
  fill: url(#vhs-glare);
}

.window-rim {
  fill: none;
  stroke: #0a0909;
  stroke-width: 3;
}

.panel {
  fill: #191817;
  stroke: #0d0c0c;
  stroke-width: 2;
}

.label {
  fill: #efe9dd;
}

.handwriting {
  font-family: "Marker Felt", "Bradley Hand", "Segoe Print", cursive;
  font-size: 17px;
  fill: #23305a; /* ballpoint blue */
  transform: rotate(-3deg);
  transform-box: fill-box;
  transform-origin: center;
}

.rule {
  stroke: #d8cfbf;
  stroke-width: 1;
}

.reel {
  animation: spin 6s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .reel {
    animation: none;
  }
}

.title {
  margin: 0;
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: 650;
  letter-spacing: -0.03em;
}

.tagline {
  margin: 0;
  font-size: 1.125rem;
  color: #57534e;
}

.stack {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin: 1rem 0 0;
  padding: 0;
  list-style: none;
}

.stack li {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.75rem;
  border: 1px solid #e7e5e4;
  border-radius: 999px;
  background: #ffffff;
  font-size: 0.875rem;
  color: #44403c;
}

.dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
}

.vue {
  background: #42b883;
}

.hono {
  background: #ff5b11;
}

.swift {
  background: #f05138;
}

.cloudflare {
  background: #f38020;
}

.hint {
  margin: 2rem 0 0;
  font-size: 0.875rem;
  color: #a8a29e;
}

.hint code {
  font-family: ui-monospace, "SF Mono", Menlo, monospace;
  color: #57534e;
}
</style>
