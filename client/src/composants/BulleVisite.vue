<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, watch } from 'vue';
import { useRouter } from 'vue-router';
import Icone from './Icone.vue';
import { enVisite } from '../visites.ts';

const router = useRouter();
const etape = computed(() => enVisite.value?.visite.etapes[enVisite.value.etape] ?? null);
let marque: Element | null = null;
let observateur: MutationObserver | null = null;

function effacer(): void {
  observateur?.disconnect();
  marque?.removeAttribute('data-visite');
  marque = null;
}
/** La page se charge après la navigation : on attend que la cible apparaisse. */
function montrer(cible: string | undefined): void {
  effacer();
  if (!cible) return;
  const chercher = () => {
    marque = document.querySelector(cible);
    if (!marque) return;
    observateur?.disconnect();
    marque.setAttribute('data-visite', '');
    marque.scrollIntoView({ block: 'nearest' });
  };
  observateur = new MutationObserver(chercher);
  observateur.observe(document.body, { childList: true, subtree: true });
  chercher();
}
watch(etape, async (e) => {
  effacer();
  if (!e) return;
  await router.push(e.route);
  await nextTick();
  montrer(e.cible);
}, { immediate: true });
onBeforeUnmount(effacer);

function avancer(pas: number): void {
  const v = enVisite.value;
  if (!v) return;
  const suivante = v.etape + pas;
  enVisite.value = suivante >= v.visite.etapes.length ? null : { ...v, etape: Math.max(0, suivante) };
}
</script>

<template>
  <aside v-if="enVisite && etape" class="visite" aria-label="Visite guidée">
    <header><Icone nom="jouer" :taille="16" /><b>{{ enVisite.visite.metier }}</b><span>{{ enVisite.etape + 1 }} / {{ enVisite.visite.etapes.length }}</span><button class="icone" title="Quitter la visite" @click="enVisite = null"><Icone nom="fermer" :taille="16" /></button></header>
    <div aria-live="polite"><h2>{{ etape.titre }}</h2><p>{{ etape.texte }}</p></div>
    <footer><button class="bouton" :disabled="enVisite.etape === 0" @click="avancer(-1)">Précédent</button><button class="bouton principal" @click="avancer(1)">{{ enVisite.etape + 1 === enVisite.visite.etapes.length ? 'Terminer' : 'Suivant' }}</button></footer>
  </aside>
</template>
