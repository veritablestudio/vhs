<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { Button } from "@ui-sdk/vue/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/vue/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/vue/menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/vue/select";
import { ref } from "vue";

// A UI SDK spike: headless parts, styled here with Tailwind.
useSeo({ title: "Backstage" });

const saved = ref("nothing yet");

// Stands in for a server write: the button stays pending until it settles.
type WaitInput = { ms: number };
function wait(input: WaitInput): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, input.ms);
  });
}

async function saveSetlist(): Promise<void> {
  await wait({ ms: 800 });
  saved.value = "the setlist";
}

async function cutSong(): Promise<void> {
  await wait({ ms: 800 });
  throw new Error("The director said no.");
}
</script>

<template>
  <main class="mx-auto max-w-lg space-y-8 p-6">
    <h1 class="text-2xl">Backstage</h1>
    <p data-testid="saved">Saved: {{ saved }}</p>

    <Button
      class="rounded-md bg-violet-700 px-3 py-1.5 text-white data-pending:opacity-60"
      @click="saveSetlist"
    >
      <span data-show="idle">Save the setlist</span>
      <span data-show="pending">Saving…</span>
    </Button>

    <Select placeholder="Pick a song">
      <SelectLabel class="block text-sm">Opener</SelectLabel>
      <SelectTrigger class="mt-1 rounded-md border px-3 py-1.5">
        <SelectValue />
      </SelectTrigger>
      <SelectContent class="rounded-md border bg-white p-1 shadow">
        <SelectItem
          value="30-90"
          class="rounded px-2 py-1 data-highlighted:bg-violet-100"
          >30/90</SelectItem
        >
        <SelectItem
          value="sunday"
          class="rounded px-2 py-1 data-highlighted:bg-violet-100"
          >Sunday</SelectItem
        >
      </SelectContent>
    </Select>

    <Menu>
      <MenuTrigger class="rounded-md border px-3 py-1.5"
        >Song actions</MenuTrigger
      >
      <MenuContent class="rounded-md border bg-white p-1 shadow">
        <MenuItem
          value="rename"
          class="rounded px-2 py-1 data-highlighted:bg-violet-100"
          >Rename</MenuItem
        >
        <MenuItem
          value="cut"
          class="rounded px-2 py-1 data-highlighted:bg-violet-100 data-pending:opacity-60"
          @select="cutSong"
          >Cut from the show</MenuItem
        >
      </MenuContent>
    </Menu>

    <Dialog>
      <DialogTrigger class="rounded-md border px-3 py-1.5"
        >Add a song</DialogTrigger
      >
      <DialogBackdrop class="fixed inset-0 bg-black/30" />
      <DialogContent class="rounded-lg bg-white p-6 shadow-xl">
        <DialogTitle class="text-lg">Add a song</DialogTitle>
        <DialogDescription class="text-sm"
          >It goes to the end of the setlist.</DialogDescription
        >
        <DialogClose
          class="mt-4 rounded-md bg-violet-700 px-3 py-1.5 text-white data-pending:opacity-60"
          :action="saveSetlist"
          >Add</DialogClose
        >
      </DialogContent>
    </Dialog>
  </main>
</template>

<style>
[data-slot="button"]:not([data-pending]) [data-show="pending"],
[data-slot="button"][data-pending] [data-show="idle"] {
  display: none;
}
</style>
