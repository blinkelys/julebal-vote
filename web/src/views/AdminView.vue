<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { adminLogin, adminLogout, adminVotes, errorCode, type AdminRow } from '../api';

const loggedIn = ref(false);
const checking = ref(true);
const rows = ref<AdminRow[]>([]);
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);
let timer: number | undefined;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

async function load() {
  try {
    rows.value = await adminVotes();
    loggedIn.value = true;
  } catch (err) {
    if (errorCode(err) === 'unauthorized') loggedIn.value = false;
  } finally {
    checking.value = false;
  }
}

async function login() {
  busy.value = true;
  error.value = '';
  try {
    await adminLogin(email.value, password.value);
    password.value = '';
    await load();
  } catch (err) {
    error.value = errorCode(err) === 'invalid_login' ? 'Feil e-post eller passord.' : 'For mange forsøk eller serverfeil.';
  } finally {
    busy.value = false;
  }
}

async function logout() {
  await adminLogout();
  loggedIn.value = false;
  rows.value = [];
}

onMounted(() => {
  load();
  timer = window.setInterval(() => loggedIn.value && load(), 15000);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <p v-if="checking" class="text-center text-slate-400">Laster …</p>

  <form v-else-if="!loggedIn" class="mx-auto max-w-sm space-y-3" @submit.prevent="login">
    <h1 class="mb-4 text-2xl font-bold">Admin</h1>
    <input
      v-model="email"
      type="email"
      autocomplete="username"
      placeholder="E-post"
      required
      class="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3"
    />
    <input
      v-model="password"
      type="password"
      autocomplete="current-password"
      placeholder="Passord"
      required
      class="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3"
    />
    <p v-if="error" class="text-sm text-red-400">{{ error }}</p>
    <button :disabled="busy" class="w-full rounded-lg bg-red-600 py-3 font-semibold hover:bg-red-500 disabled:opacity-40">
      Logg inn
    </button>
  </form>

  <section v-else>
    <div class="mb-4 flex items-center gap-3">
      <h1 class="flex-1 text-2xl font-bold">Stemte sanger</h1>
      <button class="rounded-lg bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700" @click="load">Oppdater</button>
      <button class="rounded-lg bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700" @click="logout">Logg ut</button>
    </div>
    <p class="mb-4 text-sm text-slate-400">Eldste først. Oppdateres automatisk hvert 15. sekund.</p>

    <p v-if="!rows.length" class="py-8 text-center text-slate-400">Ingen stemmer ennå.</p>
    <ol v-else class="space-y-2">
      <li v-for="(row, i) in rows" :key="row.id" class="flex items-center gap-3 rounded-lg bg-slate-900 p-2">
        <span class="w-6 text-right text-sm text-slate-500">{{ i + 1 }}</span>
        <img :src="row.cover" alt="" class="size-12 shrink-0 rounded" loading="lazy" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-medium">{{ row.title }}</span>
          <span class="block truncate text-sm text-slate-400">{{ row.artist }} · {{ time(row.firstVotedAt) }}</span>
        </span>
        <span v-if="row.count > 1" class="shrink-0 rounded-full bg-red-600 px-3 py-1 text-sm font-bold">
          {{ row.count }} stemmer
        </span>
      </li>
    </ol>
  </section>
</template>
