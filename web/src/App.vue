<script setup lang="ts">
import SnowFall from './components/SnowFall.vue';
import tree from './assets/tree.jpg';
</script>

<template>
  <div
    aria-hidden="true"
    class="fixed inset-0 z-0 bg-cover bg-top opacity-90"
    :style="{ backgroundImage: `url(${tree})` }"
  />
  <div aria-hidden="true" class="fixed inset-0 z-0 bg-gradient-to-b from-pine-950/10 via-pine-950/70 to-pine-950" />
  <SnowFall />
  <main class="relative z-10 mx-auto min-h-screen max-w-2xl px-4 py-8 text-white">
    <RouterView />
  </main>
</template>
