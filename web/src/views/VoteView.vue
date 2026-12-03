<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { errorCode, getSongs, getStatus, vote, type Song, type Status } from '../api';

const status = ref<Status | null>(null);
const songs = ref<Song[]>([]);
const selected = ref<Song[]>([]);
const query = ref('');
const loading = ref(false);
const sending = ref(false);
const message = ref('');
const error = ref('');
const now = ref(Date.now());

let timer: number | undefined;
let searchTimer: number | undefined;

const voted = computed(() => new Set(status.value?.votedTrackIds ?? []));
const maxVotes = computed(() => status.value?.votesPerRound ?? 3);
const waitMs = computed(() => {
  const next = status.value?.nextVoteAt;
  return next ? Math.max(0, new Date(next).getTime() - now.value) : 0;
});
const canVote = computed(() => !!status.value && waitMs.value === 0);
const countdown = computed(() => {
  const s = Math.ceil(waitMs.value / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});

const messages: Record<string, string> = {
  cooldown: 'Du må vente før du kan stemme igjen.',
  already_voted: 'Du har allerede stemt på en av disse sangene.',
  unknown_track: 'Fant ikke en av sangene. Prøv en annen.',
  blocked_track: 'En av sangene er ikke tillatt. Velg en annen.',
  invalid_tracks: 'Ugyldig valg av sanger.',
};

function isSelected(song: Song) {
  return selected.value.some((s) => s._id === song._id);
}

function toggle(song: Song) {
  if (isSelected(song)) {
    selected.value = selected.value.filter((s) => s._id !== song._id);
  } else if (selected.value.length < maxVotes.value) {
    selected.value.push(song);
  }
}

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

async function submit() {
  if (!selected.value.length || sending.value) return;
  sending.value = true;
  error.value = '';
  message.value = '';
  try {
    await vote(selected.value.map((s) => s._id));
    message.value = 'Takk! Stemmene dine er registrert. 🎄';
    selected.value = [];
  } catch (err) {
    error.value = messages[errorCode(err) ?? ''] ?? 'Noe gikk galt. Prøv igjen.';
  } finally {
    sending.value = false;
    await loadStatus();
  }
}

watch(query, () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(loadSongs, 400);
});

watch(canVote, (ok, was) => {
  if (ok && was === false) message.value = '';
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
  <header class="mb-6 text-center">
    <h1 class="text-3xl font-bold">🎄 Julebal</h1>
    <p class="mt-1 text-slate-400">
      Stem på sangene du vil høre! Du får {{ maxVotes }} stemmer hvert 10. minutt, og kan bare stemme på samme
      sang én gang.
    </p>
  </header>

  <div v-if="message" class="mb-4 rounded-lg bg-emerald-900/60 p-3 text-center text-emerald-100">{{ message }}</div>
  <div v-if="error" class="mb-4 rounded-lg bg-red-900/60 p-3 text-center text-red-100">{{ error }}</div>

  <div v-if="status && !canVote" class="mb-6 rounded-lg bg-slate-800 p-4 text-center">
    <p class="text-slate-300">Neste stemmerunde om</p>
    <p class="text-4xl font-bold tabular-nums">{{ countdown }}</p>
  </div>

  <input
    v-model="query"
    type="search"
    placeholder="Søk etter sang eller artist"
    maxlength="80"
    class="mb-4 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 outline-none focus:border-red-500"
  />

  <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
    {{ query.trim() ? 'Søkeresultater' : 'Populært nå' }}
  </h2>

  <p v-if="loading" class="py-8 text-center text-slate-400">Laster …</p>
  <p v-else-if="!songs.length" class="py-8 text-center text-slate-400">Ingen sanger funnet.</p>

  <ul v-else class="space-y-2 pb-32">
    <li v-for="song in songs" :key="song._id">
      <button
        type="button"
        :disabled="!canVote || voted.has(song._id) || (!isSelected(song) && selected.length >= maxVotes)"
        class="flex w-full items-center gap-3 rounded-lg border p-2 text-left transition disabled:opacity-40"
        :class="isSelected(song) ? 'border-red-500 bg-red-950/60' : 'border-slate-800 bg-slate-900 hover:border-slate-600'"
        @click="toggle(song)"
      >
        <img :src="song.cover" alt="" class="size-12 shrink-0 rounded" loading="lazy" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-medium">{{ song.title }}</span>
          <span class="block truncate text-sm text-slate-400">{{ song.artist }}</span>
        </span>
        <span class="shrink-0 text-sm">
          <template v-if="voted.has(song._id)">Stemt ✓</template>
          <template v-else-if="isSelected(song)">Valgt ✓</template>
        </span>
      </button>
    </li>
  </ul>

  <div v-if="canVote" class="fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-950/95 p-4 backdrop-blur">
    <div class="mx-auto flex max-w-2xl items-center gap-4">
      <p class="flex-1 text-sm text-slate-300">Valgt {{ selected.length }} av {{ maxVotes }}</p>
      <button
        type="button"
        :disabled="!selected.length || sending"
        class="rounded-lg bg-red-600 px-5 py-3 font-semibold hover:bg-red-500 disabled:opacity-40"
        @click="submit"
      >
        {{ sending ? 'Sender …' : 'Send stemmer' }}
      </button>
    </div>
  </div>
</template>
