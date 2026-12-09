<!-- The page a fresh VHS app opens on, until you write your own. -->
<template>
  <main class="welcome">
    <svg class="tape" viewBox="0 0 320 196" role="img" aria-label="A VHS tape">
      <rect class="body" x="6" y="6" width="308" height="184" rx="16" />
      <rect class="label" x="30" y="24" width="260" height="44" rx="5" />
      <text class="brand" x="46" y="54">VHS</text>
      <text class="side" x="274" y="51" text-anchor="end">vue · hono</text>
      <rect class="window" x="66" y="90" width="188" height="68" rx="12" />
      <path class="ribbon" d="M 112 148 L 208 148" />
      <g class="reel" style="transform-origin: 112px 124px">
        <circle class="pack" cx="112" cy="124" r="25" />
        <circle class="hub" cx="112" cy="124" r="10" />
        <rect class="spoke" x="110" y="110" width="4" height="9" rx="1" />
        <rect class="spoke" x="110" y="129" width="4" height="9" rx="1" />
        <rect class="spoke" x="98" y="122" width="9" height="4" rx="1" />
        <rect class="spoke" x="117" y="122" width="9" height="4" rx="1" />
      </g>
      <g class="reel" style="transform-origin: 208px 124px">
        <circle class="pack thin" cx="208" cy="124" r="17" />
        <circle class="hub" cx="208" cy="124" r="10" />
        <rect class="spoke" x="206" y="110" width="4" height="9" rx="1" />
        <rect class="spoke" x="206" y="129" width="4" height="9" rx="1" />
        <rect class="spoke" x="194" y="122" width="9" height="4" rx="1" />
        <rect class="spoke" x="213" y="122" width="9" height="4" rx="1" />
      </g>
      <circle class="screw" cx="24" cy="172" r="4" />
      <circle class="screw" cx="296" cy="172" r="4" />
    </svg>

    <h1 class="title">Welcome to VHS</h1>
    <p class="tagline">Vue and Hono, beautifully paired.</p>

    <ul class="stack">
      <li><span class="dot vue"></span>Vue</li>
      <li><span class="dot hono"></span>Hono</li>
      <li><span class="dot swift"></span>Swift</li>
      <li><span class="dot realtime"></span>Realtime</li>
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
  width: min(320px, 80vw);
  height: auto;
  margin-bottom: 1rem;
  filter: drop-shadow(0 18px 24px rgb(28 25 23 / 0.18));
}

.body {
  fill: #1c1917;
}

.label {
  fill: #f5f0e6;
}

.brand {
  fill: #1c1917;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.side {
  fill: #78716c;
  font-family: ui-monospace, "SF Mono", Menlo, monospace;
  font-size: 11px;
}

.window {
  fill: #0c0a09;
  stroke: #44403c;
  stroke-width: 2;
}

.ribbon {
  stroke: #57534e;
  stroke-width: 2;
}

.pack {
  fill: #3a3431;
}

.hub {
  fill: #e7e5e4;
}

.spoke {
  fill: #1c1917;
}

.screw {
  fill: #292524;
  stroke: #44403c;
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

.realtime {
  background: #8b5cf6;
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
