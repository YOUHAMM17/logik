<script setup lang="ts">
import { ICONES, type NomIcone } from '../icones.ts';

defineProps<{ nom: NomIcone; taille?: number }>();
</script>

<template>
  <svg :width="taille ?? 20" :height="taille ?? 20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="ICONES[nom]" />
  </svg>
</template>
