---
title: Data on pages
description: Load API data into a page with useQuery, built in and kept fresh.
group: Build
order: 6
---

# Data on pages

A page that shows API data loads it with `useQuery`, passing the generated
client function:

```vue
<script setup lang="ts">
import { useQuery } from "@veritable/vhs/vue";
import { song } from "../song.client.ts";

const { result, loading, refreshing, refresh } = useQuery({ query: song.list });
const sunday = useQuery({ query: song.read, input: { slug: "sunday" } });
</script>

<template>
  <p v-if="loading">Loading…</p>
  <ul v-else-if="result?.ok">
    <li v-for="each in result.value" :key="each.slug">{{ each.title }}</li>
  </ul>
</template>
```

## What you get back

- `result`: the latest `Result`, or nothing yet.
- `loading`: true only when there's nothing to show yet. Hide the content.
- `refreshing`: true while a newer answer is coming for one already shown.
  Show something small, like a spinner in a corner.
- `refresh()`: ask again now.

## Built pages hold real data

On an `ssg` page, the build waits for the answer, so the HTML holds the real
songs, and so does its `.md` copy. Search engines and AI readers see the data,
and nothing flickers when the page opens.

Once the page is open, it asks again in the background. A page built days ago
shows today's songs a moment later.

## It refreshes when data changes

When a service changes data, it says what changed:

```ts
publish({ channel: "song" });
```

Every `useQuery` on screen that reads songs asks again. `song.list` listens
to `song`, and `song.read({ slug: "30-90" })` listens to `song/30-90`.
Publishing `song/30-90` tells `song` too.

## Under the hood

Answers are kept by function and input. Going back to a page shows the last
answer right away while a fresh one loads.

The build saves each page's answers into its HTML. When the page opens,
`useQuery` starts from those instead of asking again before the first paint.

`publish` adds the channel to the response's `vhs-channels` header. The client
reads that header after every call and refreshes the queries listening to
those channels. Today that covers changes you make yourself. Changes made by
other people will arrive over a live connection later.
