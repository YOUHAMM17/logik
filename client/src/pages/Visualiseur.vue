<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import TableRapport from '../composants/TableRapport.vue';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { fermerFenetre } from '../fenetres.ts';
import { exporterCsv } from '../export.ts';
import type { Rapport } from '../../../moteur/rapports.ts';

const props = defineProps<{ rapport: string }>();
const route = useRoute();
const router = useRouter();
const donnees = ref<Rapport | null>(null);
const zoom = ref(100);

onMounted(async () => {
  const q = route.query as Record<string, string>;
  try {
    donnees.value = await appeler('rapports.produire', {
      rapport: props.rapport, criteres: { dePeriode: q.de ?? '', aPeriode: q.a ?? '', duCompte: q.du ?? '', auCompte: q.au ?? '', zeros: q.zeros === '1' },
    });
    document.title = `${donnees.value.titre} | Logik`;
  } catch (e) { await avertir(e); fermerFenetre(router); }
});

function exporter(): void {
  const r = donnees.value!;
  // Montants en nombres décimaux simples : Excel peut les additionner.
  exporterCsv(r.titre, r.colonnes.map((c) => c.titre), r.lignes.map((l) => l.valeurs.map((v) => (typeof v === 'number' ? (v / 100).toFixed(2).replace('.', ',') : v))));
}
const imprimer = () => window.print();
</script>

<template>
  <div v-if="donnees" class="visualiseur">
    <header>
      <button class="bouton" @click="exporter"><Icone nom="excel" :taille="16" />Exporter vers CSV</button>
      <button class="bouton" @click="imprimer"><Icone nom="imprimer" :taille="16" />Imprimer</button>
      <label>Zoom <select v-model.number="zoom"><option v-for="z in [75, 100, 125, 150]" :key="z" :value="z">{{ z }} %</option></select></label>
      <button class="bouton" @click="fermerFenetre(router)"><Icone nom="fermer" :taille="16" />Fermer</button>
    </header>
    <article class="feuille" :style="{ zoom: zoom / 100 }">
      <div class="entete"><b>{{ donnees.compagnie }}</b><span>Date : {{ donnees.genereLe }}</span></div>
      <h1>{{ donnees.titre }}</h1><p>{{ donnees.sousTitre }}</p>
      <TableRapport :rapport="donnees" />
      <p class="note">Prototype Logik. Données fictives.</p>
    </article>
  </div>
</template>
