<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import {
  adminBlock,
  adminBlocked,
  adminClear,
  adminLogin,
  adminLogout,
  adminRemove,
  adminUnblock,
  adminVotes,
  errorCode,
  type AdminRow,
} from '../api';

const loggedIn = ref(false);
const checking = ref(true);
const rows = ref<AdminRow[]>([]);
const blocked = ref<Awaited<ReturnType<typeof adminBlocked>>>([]);
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);
let timer: number | undefined;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

async function load() {
  try {
    [rows.value, blocked.value] = await Promise.all([adminVotes(), adminBlocked()]);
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

async function act(fn: () => Promise<unknown>, question: string) {
  if (!confirm(question)) return;
  try {
    await fn();
  } catch {
    alert('Noe gikk galt. Prøv igjen.');
  }
  await load();
}

const remove = (row: AdminRow) =>
  act(() => adminRemove(row.id), `Fjerne alle stemmer på «${row.title}»? Folk kan stemme på den igjen.`);
const block = (row: AdminRow) =>
  act(() => adminBlock(row.id), `Blokkere «${row.title}»? Stemmene slettes og ingen kan stemme på den.`);
const clearAll = () =>
  act(() => adminClear(), 'Slette ALLE stemmer? Dette kan ikke angres. Blokkerte sanger forblir blokkert.');
const unblock = (row: { id: number; title: string }) =>
  act(() => adminUnblock(row.id), `Oppheve blokkering av «${row.title}»?`);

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
  <p v-if="checking" class="text-center text-white/60">Laster …</p>

  <form v-else-if="!loggedIn" class="mx-auto mt-16 max-w-sm space-y-3" @submit.prevent="login">
    <h1 class="glow mb-4 text-center font-festive text-5xl font-bold text-gold-400">Admin</h1>
    <input
      v-model="email"
      type="email"
      autocomplete="username"
      placeholder="E-post"
      required
      class="card w-full px-4 py-3 text-white outline-none placeholder:text-white/50 focus:border-gold-400"
    />
    <input
      v-model="password"
      type="password"
      autocomplete="current-password"
      placeholder="Passord"
      required
      class="card w-full px-4 py-3 text-white outline-none placeholder:text-white/50 focus:border-gold-400"
    />
    <p v-if="error" class="text-sm text-berry-500">{{ error }}</p>
    <button :disabled="busy" class="w-full rounded-full bg-berry-500 py-3 font-bold hover:bg-berry-600 disabled:opacity-40">
      Logg inn
    </button>
  </form>

  <section v-else>
    <div class="mb-4 flex items-center gap-3">
      <h1 class="glow flex-1 font-festive text-4xl font-bold text-gold-400">Stemte sanger</h1>
      <button class="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20" @click="load">Oppdater</button>
      <button class="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20" @click="logout">Logg ut</button>
    </div>
    <div class="mb-4 flex items-center gap-3">
      <p class="flex-1 text-sm text-white/60">Eldste først. Oppdateres automatisk hvert 15. sekund.</p>
      <button
        v-if="rows.length"
        class="rounded-lg bg-berry-600 px-3 py-2 text-sm font-bold hover:bg-berry-500"
        @click="clearAll"
      >
        Tøm alle
      </button>
    </div>

    <p v-if="!rows.length" class="py-8 text-center text-white/60">Ingen stemmer ennå.</p>
    <ol v-else class="space-y-2">
      <li v-for="(row, i) in rows" :key="row.id" class="card flex items-center gap-3 p-2">
        <span class="w-6 text-right text-sm text-white/40">{{ i + 1 }}</span>
        <img :src="row.cover" alt="" class="size-12 shrink-0 rounded" loading="lazy" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-medium">{{ row.title }}</span>
          <span class="block truncate text-sm text-white/60">{{ row.artist }} · {{ time(row.firstVotedAt) }}</span>
        </span>
        <span v-if="row.count > 1" class="shrink-0 rounded-full bg-gold-400 px-3 py-1 text-sm font-bold text-pine-950">
          {{ row.count }} stemmer
        </span>
        <button class="shrink-0 rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20" @click="remove(row)">
          Fjern
        </button>
        <button class="shrink-0 rounded bg-berry-600 px-2 py-1 text-xs hover:bg-berry-500" @click="block(row)">
          Blokker
        </button>
      </li>
    </ol>

    <template v-if="blocked.length">
      <h2 class="mt-8 mb-2 text-sm font-bold uppercase tracking-widest text-gold-300">Blokkerte sanger</h2>
      <ul class="space-y-2">
        <li v-for="row in blocked" :key="row.id" class="card flex items-center gap-3 p-2 opacity-70">
          <img :src="row.cover" alt="" class="size-10 shrink-0 rounded" loading="lazy" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">{{ row.title }}</span>
            <span class="block truncate text-sm text-white/60">{{ row.artist }}</span>
          </span>
          <button class="shrink-0 rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20" @click="unblock(row)">
            Opphev
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
