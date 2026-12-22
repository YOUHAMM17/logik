<script setup lang="ts">
import { computed } from 'vue';
import { libellePeriode } from '../../../moteur/dates.ts';
import { formater } from '../../../moteur/montants.ts';
import type { MoisResultat } from '../../../moteur/tableau.ts';

const { mois } = defineProps<{ mois: MoisResultat[] }>();
/** Échelle arrondie à un pas lisible, commune aux deux séries : un seul axe. */
const echelle = computed(() => {
  const max = Math.max(1, ...mois.flatMap((m) => [m.revenus, m.depenses]));
  const brut = max / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((x) => x * puissance).find((x) => x >= brut)!;
  const n = Math.ceil(max / pas);
  return { haut: pas * n, graduations: Array.from({ length: n + 1 }, (_, i) => i * pas) };
});
const compact = (cents: number) => (cents >= 100_000 ? `${(cents / 100_000).toLocaleString('fr-CA')} k` : String(cents / 100));
const hauteur = (v: number) => `${(Math.max(0, v) / echelle.value.haut) * 100}%`;
const court = (p: string) => new Date(`${p}-15T12:00:00`).toLocaleString('fr-CA', { month: 'short' }).replace('.', '').slice(0, 4);
</script>

<template>
  <figure class="graphique">
    <figcaption><b>Revenus et dépenses par mois ($)</b><span class="cle revenus">Revenus</span><span class="cle depenses">Dépenses</span></figcaption>
    <div class="trace">
      <span v-for="g in echelle.graduations" :key="g" class="graduation" :style="{ bottom: `${(g / echelle.haut) * 100}%` }"><i>{{ compact(g) }}</i></span>
      <div class="bandes">
        <div v-for="m in mois" :key="m.periode" class="bande" tabindex="0" role="img" :aria-label="`${libellePeriode(m.periode)} : revenus ${formater(m.revenus)}, dépenses ${formater(m.depenses)}`">
          <span class="barre-valeur revenus" :style="{ height: hauteur(m.revenus) }" /><span class="barre-valeur depenses" :style="{ height: hauteur(m.depenses) }" />
          <span class="bulle"><b>{{ libellePeriode(m.periode) }}</b><span>Revenus <b>{{ formater(m.revenus) }}</b></span><span>Dépenses <b>{{ formater(m.depenses) }}</b></span><span>Résultat <b>{{ formater(m.revenus - m.depenses) }}</b></span></span>
        </div>
      </div>
    </div>
    <div class="axe" aria-hidden="true"><span v-for="m in mois" :key="m.periode">{{ court(m.periode) }}</span></div>
    <details><summary>Voir les chiffres</summary>
      <table class="lignes"><thead><tr><th>Mois</th><th class="montant">Revenus</th><th class="montant">Dépenses</th><th class="montant">Résultat</th></tr></thead>
        <tbody><tr v-for="m in mois" :key="m.periode"><td>{{ libellePeriode(m.periode) }}</td><td class="montant">{{ formater(m.revenus) }}</td><td class="montant">{{ formater(m.depenses) }}</td><td class="montant">{{ formater(m.revenus - m.depenses) }}</td></tr></tbody></table>
    </details>
  </figure>
</template>
