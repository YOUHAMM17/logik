<script setup lang="ts">
import { relais } from './relais.ts';
</script>

<template>
  <p v-if="relais" class="aide">Sur ce site, un modèle ouvert hébergé par Cloudflare répond en direct. N'y mettez aucune vraie donnée : c'est une démonstration publique.</p>
</template>
