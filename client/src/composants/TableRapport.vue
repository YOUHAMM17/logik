<script setup lang="ts">
import type { ColonneRapport, Rapport } from '../../../moteur/rapports.ts';
import { formater } from '../../../moteur/montants.ts';

defineProps<{ rapport: Rapport }>();
function rendre(v: string | number | null, c: ColonneRapport): string {
  if (v === null) return c.type === 'pourcent' ? '--' : '';
  if (typeof v === 'string') return v;
  return c.type === 'pourcent' ? `${formater(v)} %` : v < 0 ? `(${formater(-v)})` : formater(v);
}
</script>

<template>
  <table class="table-rapport">
    <thead><tr><th v-for="c in rapport.colonnes" :key="c.titre" scope="col" :class="c.type">{{ c.titre }}</th></tr></thead>
    <tbody>
      <tr v-for="(l, i) in rapport.lignes" :key="i" :class="l.genre">
        <td v-for="(c, j) in rapport.colonnes" :key="j" :class="c.type">{{ rendre(l.valeurs[j] ?? null, c) }}</td>
      </tr>
    </tbody>
  </table>
</template>
