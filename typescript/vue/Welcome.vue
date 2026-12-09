<!-- The page a fresh VHS app opens on, until you write your own. -->
<template>
  <main class="welcome">
    <svg
      class="tape"
      viewBox="0 0 360 200"
      role="img"
      aria-label="A VHS tape, its reels turning"
    >
      <defs>
        <linearGradient id="vhs-shell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2a2724" />
          <stop offset="0.5" stop-color="#1b1917" />
          <stop offset="1" stop-color="#121110" />
        </linearGradient>
        <linearGradient id="vhs-glare" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff" stop-opacity="0.14" />
          <stop offset="0.45" stop-color="#ffffff" stop-opacity="0.03" />
          <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
        <radialGradient id="vhs-pack">
          <stop offset="0.35" stop-color="#3b2e26" />
          <stop offset="1" stop-color="#1e1713" />
        </radialGradient>
        <clipPath id="vhs-window">
          <rect x="92" y="80" width="176" height="62" rx="8" />
        </clipPath>
      </defs>

      <rect class="shell" x="4" y="4" width="352" height="192" rx="10" />
      <rect class="edge" x="4.5" y="4.5" width="351" height="191" rx="9.5" />

      <rect class="recess" x="38" y="15" width="284" height="50" rx="5" />
      <rect class="label" x="44" y="20" width="272" height="40" rx="2" />
      <path class="rule" d="M 58 34 H 302 M 58 47 H 302" />

      <g class="ribs">
        <rect x="26" y="84" width="3" height="54" rx="1.5" />
        <rect x="34" y="84" width="3" height="54" rx="1.5" />
        <rect x="42" y="84" width="3" height="54" rx="1.5" />
        <rect x="50" y="84" width="3" height="54" rx="1.5" />
        <rect x="58" y="84" width="3" height="54" rx="1.5" />
        <rect x="66" y="84" width="3" height="54" rx="1.5" />
        <rect x="287" y="84" width="3" height="54" rx="1.5" />
        <rect x="295" y="84" width="3" height="54" rx="1.5" />
        <rect x="303" y="84" width="3" height="54" rx="1.5" />
        <rect x="311" y="84" width="3" height="54" rx="1.5" />
        <rect x="319" y="84" width="3" height="54" rx="1.5" />
        <rect x="327" y="84" width="3" height="54" rx="1.5" />
      </g>

      <rect class="window" x="92" y="80" width="176" height="62" rx="8" />
      <g clip-path="url(#vhs-window)">
        <circle class="pack" cx="138" cy="111" r="29" />
        <circle class="pack" cx="222" cy="111" r="19" />
        <path class="ribbon" d="M 138 140 L 222 130" />
        <g class="reel" style="transform-origin: 138px 111px">
          <circle class="hub" cx="138" cy="111" r="11" />
          <circle class="core" cx="138" cy="111" r="6" />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(0 138 111)"
          />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(60 138 111)"
          />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(120 138 111)"
          />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(180 138 111)"
          />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(240 138 111)"
          />
          <rect
            x="136.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(300 138 111)"
          />
        </g>
        <g class="reel" style="transform-origin: 222px 111px">
          <circle class="hub" cx="222" cy="111" r="11" />
          <circle class="core" cx="222" cy="111" r="6" />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(0 222 111)"
          />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(60 222 111)"
          />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(120 222 111)"
          />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(180 222 111)"
          />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(240 222 111)"
          />
          <rect
            x="220.5"
            y="100"
            width="3"
            height="5"
            rx="1"
            transform="rotate(300 222 111)"
          />
        </g>
        <path class="glare" d="M 92 80 H 200 L 150 142 H 92 Z" />
      </g>
      <rect class="window-rim" x="92" y="80" width="176" height="62" rx="8" />

      <path class="flap" d="M 14 156 H 346" />
      <text class="engraving-shadow" x="180" y="184" text-anchor="middle">
        VHS
      </text>
      <text class="engraving" x="180" y="183" text-anchor="middle">VHS</text>
    </svg>

    <h1 class="title">Welcome to VHS</h1>
    <p class="tagline">A framework for realtime web and Apple apps.</p>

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
  width: min(360px, 82vw);
  height: auto;
  margin-bottom: 1rem;
  filter: drop-shadow(0 22px 28px rgb(28 25 23 / 0.22))
    drop-shadow(0 4px 6px rgb(28 25 23 / 0.18));
}

.shell {
  fill: url(#vhs-shell);
}

.edge {
  fill: none;
  stroke: rgb(255 255 255 / 0.08);
}

.recess {
  fill: #0f0e0d;
}

.label {
  fill: #efe9dd;
}

.rule {
  stroke: #d9d1c1;
  stroke-width: 1;
}

.ribs rect {
  fill: #141312;
  stroke: rgb(255 255 255 / 0.05);
  stroke-width: 0.5;
}

.window {
  fill: #0b0a0a;
}

.window-rim {
  fill: none;
  stroke: #3a3633;
  stroke-width: 2;
}

.pack {
  fill: url(#vhs-pack);
}

.ribbon {
  stroke: #2e241e;
  stroke-width: 2;
}

.hub {
  fill: #ece8e1;
}

.core {
  fill: #1c1917;
}

.reel rect {
  fill: #2a2522;
}

.glare {
  fill: url(#vhs-glare);
}

.flap {
  stroke: #0d0c0b;
  stroke-width: 1.5;
}

.engraving,
.engraving-shadow {
  font-family: "Helvetica Neue", Arial, sans-serif;
  font-size: 24px;
  font-style: italic;
  font-weight: 900;
  letter-spacing: 0.08em;
}

.engraving {
  fill: #2c2926;
  stroke: rgb(255 255 255 / 0.12);
  stroke-width: 0.6;
}

.engraving-shadow {
  fill: #0c0b0a;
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
