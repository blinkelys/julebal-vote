<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { errorCode, getSongs, getStatus, vote, type Song, type Status } from '../api';

const status = ref<Status | null>(null);
const songs = ref<Song[]>([]);
const query = ref('');
const loading = ref(false);
const sendingId = ref<number | null>(null);
const message = ref('');
const error = ref('');
const now = ref(Date.now());

let timer: number | undefined;
let searchTimer: number | undefined;

const waitMs = computed(() => {
  const next = status.value?.nextVoteAt;
  return next ? Math.max(0, new Date(next).getTime() - now.value) : 0;
});
const canVote = computed(() => !!status.value && waitMs.value === 0);
const seconds = computed(() => Math.ceil(waitMs.value / 1000));
const countdown = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`);

const messages: Record<string, string> = {
  cooldown: 'Du må vente litt før du kan stemme igjen.',
  unknown_track: 'Fant ikke sangen. Prøv en annen.',
  blocked_track: 'Denne sangen er ikke tillatt. Velg en annen.',
};

async function loadStatus() {
  try {
    status.value = await getStatus();
  } catch {
    error.value = 'Kunne ikke koble til serveren. Prøv igjen senere.';
  }
}

async function loadSongs() {
  loading.value = true;
  try {
    songs.value = await getSongs(query.value.trim());
  } catch {
    error.value = 'Kunne ikke hente sanger. Prøv igjen.';
  } finally {
    loading.value = false;
  }
}

async function castVote(song: Song) {
  if (!canVote.value || sendingId.value) return;
  sendingId.value = song._id;
  error.value = '';
  message.value = '';
  try {
    await vote([song._id]);
    message.value = `Takk! Du stemte på «${song.title}» 🎄`;
  } catch (err) {
    error.value = messages[errorCode(err) ?? ''] ?? 'Noe gikk galt. Prøv igjen.';
  } finally {
    sendingId.value = null;
    await loadStatus();
  }
}

watch(query, () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(loadSongs, 400);
});

onMounted(() => {
  loadStatus();
  loadSongs();
  timer = window.setInterval(() => (now.value = Date.now()), 1000);
});

onUnmounted(() => {
  clearInterval(timer);
  clearTimeout(searchTimer);
});
</script>

<template>
  <header class="mb-8 pt-10 text-center">
    <p class="text-sm font-bold uppercase tracking-[0.3em] text-gold-300">God jul</p>
    <h1 class="glow font-festive text-6xl font-bold text-gold-400 sm:text-7xl">Julebal</h1>
    <p class="mx-auto mt-3 max-w-md text-white/80">
      Stem på sangene du vil danse til! Du kan stemme én gang i minuttet, og gjerne på samme sang flere ganger.
    </p>
  </header>

  <div class="sticky top-3 z-20 mb-6 space-y-3">
    <div class="card flex items-center gap-3 px-4 py-3">
      <span class="text-2xl">{{ canVote ? '🎁' : '⏳' }}</span>
      <p v-if="!status" class="text-white/70">Laster …</p>
      <p v-else-if="canVote" class="font-bold text-gold-300">Du kan stemme nå! Trykk på en sang.</p>
      <p v-else class="flex-1">
        Neste stemme om <span class="font-bold tabular-nums text-gold-300">{{ countdown }}</span>
      </p>
      <span
        v-if="status && !canVote"
        class="h-1.5 w-20 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        :aria-valuenow="60 - seconds"
        aria-valuemax="60"
      >
        <span class="block h-full bg-gold-400 transition-all" :style="{ width: `${((60 - seconds) / 60) * 100}%` }" />
      </span>
    </div>

    <p v-if="message" class="card border-emerald-400/30 bg-emerald-900/50 px-4 py-3 text-center">{{ message }}</p>
    <p v-if="error" class="card border-berry-500/40 bg-berry-600/40 px-4 py-3 text-center">{{ error }}</p>
  </div>

  <input
    v-model="query"
    type="search"
    placeholder="🔍 Søk etter sang eller artist"
    maxlength="80"
    class="card mb-5 w-full px-5 py-3.5 text-white outline-none placeholder:text-white/50 focus:border-gold-400"
  />

  <h2 class="mb-3 text-sm font-bold uppercase tracking-widest text-gold-300">
    {{ query.trim() ? 'Søkeresultater' : '🔥 Populært nå' }}
  </h2>

  <p v-if="loading" class="py-10 text-center text-white/60">Laster sanger …</p>
  <p v-else-if="!songs.length" class="py-10 text-center text-white/60">Ingen sanger funnet.</p>

  <ul v-else class="space-y-2 pb-10">
    <li v-for="song in songs" :key="song._id" class="card flex items-center gap-3 p-2 pr-3">
      <img :src="song.cover" alt="" class="size-14 shrink-0 rounded-xl shadow-lg" loading="lazy" />
      <span class="min-w-0 flex-1">
        <span class="block truncate font-bold">{{ song.title }}</span>
        <span class="block truncate text-sm text-white/60">{{ song.artist }}</span>
      </span>
      <button
        type="button"
        :disabled="!canVote || sendingId !== null"
        class="shrink-0 rounded-full bg-berry-500 px-4 py-2 text-sm font-bold shadow-lg shadow-berry-600/30 transition hover:bg-berry-600 active:scale-95 disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none"
        @click="castVote(song)"
      >
        {{ sendingId === song._id ? '…' : 'Stem' }}
      </button>
    </li>
  </ul>

  <p class="pb-4 text-center text-xs text-white/40">Sanger fra Deezer · Bilde: Wikimedia Commons (CC0)</p>
</template>
