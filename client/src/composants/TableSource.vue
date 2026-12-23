<script setup lang="ts">
import type { TableauSource } from '../../../moteur/ia/contrats.ts';
import { compter } from '../../../moteur/texte.ts';
import { formater } from '../../../moteur/montants.ts';

const { source } = defineProps<{ source: TableauSource }>();
const rendre = (v: string | number | null, i: number) => (v === null ? '' : typeof v === 'string' ? v : source.colonnes[i]!.type === 'pourcent' ? `${formater(v)} %` : formater(v));
</script>

<template>
  <details class="source">
    <summary>{{ source.titre }} <small>({{ source.lignes.length < source.total ? `${source.lignes.length} lignes sur ${source.total}` : compter(source.total, 'ligne') }})</small></summary>
    <div class="defile"><table class="lignes">
      <thead><tr><th v-for="c in source.colonnes" :key="c.titre" :class="{ montant: c.type !== 'texte' }">{{ c.titre }}</th></tr></thead>
      <tbody><tr v-for="(l, i) in source.lignes" :key="i"><td v-for="(v, j) in l" :key="j" :class="{ montant: source.colonnes[j]!.type !== 'texte' }">{{ rendre(v, j) }}</td></tr></tbody>
      <tfoot v-if="source.totaux"><tr><td v-for="(t, j) in source.totaux" :key="j" :class="{ montant: source.colonnes[j]!.type !== 'texte' }"><b>{{ j === 0 ? 'Total' : rendre(t, j) }}</b></td></tr></tfoot>
    </table></div>
  </details>
</template>
