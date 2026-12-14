<script setup lang="ts">
import { useContext, useContextKnown, useSeo } from "@veritable/vhs/vue";
import { ref } from "vue";
import type { Context } from "../../../app/context.ts";
import { auth } from "../auth.client.ts";

// Sign in with a code sent to your email, or sign out. Who you are comes
// from useContext(), which refetches by itself after each step, here and
// in your other tabs and devices. Until it's known, the page shows neither
// form, so a signed-in person never sees the sign-in form flash.
definePage({ meta: { render: "spa" } });
useSeo({ title: "Sign in" });

const context = useContext<Context>();
const known = useContextKnown();
const email = ref("");
const otp = ref("");
const codeSent = ref(false);
const problem = ref<string | undefined>(undefined);

async function sendCode(): Promise<void> {
  const result = await auth.code.create({ email: email.value });
  if (!result.ok) {
    problem.value = result.error.message;
    return;
  }
  problem.value = undefined;
  codeSent.value = true;
}

async function signIn(): Promise<void> {
  const result = await auth.session.create({
    email: email.value,
    otp: otp.value,
  });
  if (!result.ok) {
    problem.value = result.error.message;
    return;
  }
  problem.value = undefined;
  codeSent.value = false;
  otp.value = "";
}

async function signOut(): Promise<void> {
  const result = await auth.session.remove();
  if (!result.ok) {
    problem.value = result.error.message;
  }
}
</script>

<template>
  <main class="space-y-6">
    <h1 class="text-2xl font-semibold">Sign in</h1>

    <p v-if="!known" class="text-neutral-500">Checking who you are…</p>

    <div v-else-if="context.user !== null" class="space-y-4">
      <p>
        Signed in as <strong>{{ context.user.email }}</strong> ({{
          context.user.role
        }}).
      </p>
      <button
        class="rounded-md bg-primary px-3 py-1.5 text-white"
        @click="signOut"
      >
        Sign out
      </button>
    </div>

    <form v-else-if="!codeSent" class="space-y-3" @submit.prevent="sendCode">
      <label class="block text-sm text-neutral-500" for="email">Email</label>
      <input
        id="email"
        v-model="email"
        type="email"
        autocomplete="email"
        required
        class="w-full rounded-md border px-3 py-1.5"
      />
      <button class="rounded-md bg-primary px-3 py-1.5 text-white">
        Send me a code
      </button>
    </form>

    <form v-else class="space-y-3" @submit.prevent="signIn">
      <label class="block text-sm text-neutral-500" for="otp"
        >The 6-digit code sent to {{ email }}</label
      >
      <input
        id="otp"
        v-model="otp"
        inputmode="numeric"
        autocomplete="one-time-code"
        pattern="\d{6}"
        required
        class="w-full rounded-md border px-3 py-1.5"
      />
      <button class="rounded-md bg-primary px-3 py-1.5 text-white">
        Sign in
      </button>
    </form>

    <p v-if="problem !== undefined" class="text-red-600">{{ problem }}</p>
  </main>
</template>
