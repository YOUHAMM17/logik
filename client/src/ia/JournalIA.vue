<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { EDITION, requete } from '../api.ts';
import { avertir } from '../boites.ts';
import { configuration, journal, relais } from './relais.ts';

interface Appel { date: string; usage: string; mode: string; modele: string; dureeMs: number; jetonsEntree: number; jetonsSortie: number; coutEstime: number; erreur?: string }
interface EtatIA { disponible: boolean; modele: string; appels: Appel[] }
const etat = ref<EtatIA | null>(null);
const cout = computed(() => etat.value?.appels.reduce((s, a) => s + a.coutEstime, 0) ?? 0);
onMounted(async () => {
  document.title = 'Journal des appels IA | Logik';
  if (EDITION === 'web') { await configuration; etat.value = { disponible: relais.value !== '', modele: 'modèle ouvert hébergé par Cloudflare', appels: journal.lire().map((a) => ({ ...a, coutEstime: 0 })) }; }
  else try { etat.value = await requete<EtatIA>('ia/journal'); } catch (e) { await avertir(e); }
});
const dollars = (v: number) => `${v.toFixed(4).replace('.', ',')} $ US`;
</script>

<template>
  <section class="document">
    <h1>Journal des appels IA</h1>
    <p>Chaque appel est tracé : usage, modèle, durée, jetons et coût estimé. Le contenu des factures n'est pas conservé dans ce journal.</p>
    <p v-if="EDITION === 'web'" class="aide">Ce journal vit dans votre navigateur : il ne contient que vos appels.</p>
    <template v-if="etat">
      <p class="verdict" :class="etat.disponible ? 'ok' : 'neutre'"><b>{{ etat.disponible ? 'IA en direct activée' : 'IA en direct désactivée' }}</b> {{ etat.disponible ? `Modèle : ${etat.modele}.` : 'Aucun modèle configuré : Logik utilise le mode secours.' }} Coût estimé : {{ dollars(cout) }}.</p>
      <div class="defile"><table class="lignes"><thead><tr><th>Date</th><th>Usage</th><th>Mode</th><th>Modèle</th><th class="montant">Durée</th><th class="montant">Jetons</th><th class="montant">Coût estimé</th></tr></thead>
        <tbody><tr v-for="(a, i) in etat.appels" :key="i"><td>{{ new Date(a.date).toLocaleString('fr-CA') }}</td><td>{{ a.usage }}</td><td>{{ a.mode }}<template v-if="a.erreur"> ({{ a.erreur }})</template></td><td>{{ a.modele }}</td><td class="montant">{{ (a.dureeMs / 1000).toFixed(1).replace('.', ',') }} s</td><td class="montant">{{ a.jetonsEntree + a.jetonsSortie }}</td><td class="montant">{{ dollars(a.coutEstime) }}</td></tr></tbody></table></div>
      <p v-if="etat.appels.length === 0" class="vide">Aucun appel depuis l'installation.</p>
    </template>
  </section>
</template>
