<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { avertir, demander, informer } from '../boites.ts';
import { periodeCourante } from '../session.ts';
import { compter } from '../../../moteur/texte.ts';
import { libellePeriode } from '../../../moteur/dates.ts';
import type { Reponse } from '../../../moteur/index.ts';

const periodes = ref<string[]>([]);
const periode = ref(periodeCourante());
const controles = ref<Reponse<'periodes.controler'>>([]);
const bloquants = computed(() => controles.value.filter((c) => c.bloquant && !c.ok).length);

async function lister(): Promise<void> {
  const l = await appeler('listes.lire', {});
  periodes.value = l.periodes.filter((p) => p.ouverte).map((p) => `${p.annee}-${String(p.mois).padStart(2, '0')}`).filter((p) => p <= periodeCourante());
  if (!periodes.value.includes(periode.value)) periode.value = periodes.value.at(-1) ?? '';
}
/** On ouvre sur la plus ancienne période où quelque chose bloque : c'est là qu'il y a du travail. */
async function choisir(): Promise<void> {
  for (const p of periodes.value.toSorted()) {
    if ((await appeler('periodes.controler', { periode: p })).some((c) => c.bloquant && !c.ok)) { periode.value = p; return; }
  }
}
async function controler(): Promise<void> {
  if (!periode.value) { controles.value = []; return; }
  try { controles.value = await appeler('periodes.controler', { periode: periode.value }); } catch (e) { controles.value = []; await avertir(e); }
}
async function fermer(): Promise<void> {
  const reserves = controles.value.filter((c) => !c.ok && !c.bloquant).map((c) => c.titre.toLowerCase());
  if (!bloquants.value && reserves.length && await demander(`Points non réglés : ${reserves.join(', ')}. Fermer ${libellePeriode(periode.value)} quand même ?`, 'Fermer quand même', 'Revenir') !== 'Fermer quand même') return;
  try {
    await appeler('periodes.fermer', { periode: periode.value });
    await informer(`${libellePeriode(periode.value)} est fermée. Plus aucune écriture n'y est acceptée.`);
    await lister();
    await controler();
  } catch (e) { await avertir(e); }
}
onMounted(async () => {
  document.title = 'Fin de période | Logik';
  try { await lister(); await choisir(); await controler(); } catch (e) { await avertir(e); }
});
watch(periode, controler);
</script>

<template>
  <form class="criteres large" @submit.prevent="fermer">
    <header><Icone nom="grandLivre" :taille="26" /><h1>Fin de période</h1></header>
    <div class="corps">
      <p v-if="periodes.length === 0" class="vide">Toutes les périodes écoulées sont fermées.</p>
      <template v-else>
        <p><label for="periode"><b>Période à fermer :</b></label> <select id="periode" v-model="periode"><option v-for="p in periodes" :key="p" :value="p">{{ libellePeriode(p) }}</option></select></p>
        <ul class="controles">
          <li v-for="c in controles" :key="c.titre" :class="c.ok ? 'ok' : c.bloquant ? 'refus' : 'attention'">
            <Icone :nom="c.ok ? 'crochet' : c.bloquant ? 'fermer' : 'alerte'" :taille="18" /><b>{{ c.titre }}</b>
            <span>{{ c.detail }}<template v-if="!c.ok && !c.bloquant"> (n'empêche pas la fermeture)</template> <RouterLink v-if="c.lien && !c.ok" :to="c.lien">Ouvrir l'écran</RouterLink></span>
          </li>
        </ul>
      </template>
    </div>
    <footer><b role="status">{{ !controles.length ? '' : bloquants ? `${compter(bloquants, 'contrôle')} à régler avant de fermer` : 'Aucun contrôle ne bloque la fermeture' }}</b><button class="bouton" :disabled="!controles.length"><Icone nom="crochet" :taille="16" />Fermer la période</button></footer>
  </form>
</template>
