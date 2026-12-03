<script setup lang="ts">
// Decorative CSS snow; positions are random but fixed per page load
const flakes = Array.from({ length: 45 }, () => {
  const size = 2 + Math.random() * 4;
  return {
    left: `${Math.random() * 100}%`,
    width: `${size}px`,
    height: `${size}px`,
    opacity: 0.3 + Math.random() * 0.6,
    animationDuration: `${8 + Math.random() * 12}s`,
    animationDelay: `${-Math.random() * 20}s`,
    '--drift': `${-30 + Math.random() * 60}px`,
  };
});
</script>

<template>
  <div aria-hidden="true" class="pointer-events-none fixed inset-0 z-0 overflow-hidden">
    <span v-for="(style, i) in flakes" :key="i" class="flake" :style="style" />
  </div>
</template>
