<script setup lang="ts">
import type { Controle } from '../../../moteur/ia/contrats.ts';
import Icone from '../composants/Icone.vue';

defineProps<{ controles: Controle[] }>();
</script>

<template>
  <ul class="controles">
    <li v-for="c in controles" :key="c.nom" :class="c.ok ? 'ok' : 'refus'"><Icone :nom="c.ok ? 'crochet' : 'fermer'" :taille="18" /><b>{{ c.nom }}</b><span>{{ c.detail }}</span></li>
  </ul>
</template>
