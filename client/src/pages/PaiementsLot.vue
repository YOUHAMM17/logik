<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { avertir, informer } from '../boites.ts';
import { contexte } from '../session.ts';
import { formater } from '../../../moteur/montants.ts';
import type { Reponse } from '../../../moteur/index.ts';

const factures = ref<Reponse<'facturesCap.aPayer'>>([]);
const choix = ref<number[]>([]);
const date = ref(contexte.value!.aujourdhui);
const jusquAu = ref(contexte.value!.aujourdhui);
const total = computed(() => factures.value.filter((f) => choix.value.includes(f.no)).reduce((s, f) => s + f.solde, 0));

async function charger(): Promise<void> {
  try { factures.value = await appeler('facturesCap.aPayer', {}); choix.value = []; } catch (e) { await avertir(e); }
}
function selectionnerDues(): void { choix.value = factures.value.filter((f) => f.dateDue <= jusquAu.value).map((f) => f.no); }

async function payer(): Promise<void> {
  try {
    const lots = await appeler('decaissements.payer', { date: date.value, factures: choix.value });
    await informer(`Traitement effectué : ${lots.length} paiement(s), ${formater(lots.reduce((s, l) => s + l.montant, 0))} $.`);
    await charger();
  } catch (e) { await avertir(e); }
}
onMounted(() => { document.title = 'Paiements en lot | Logik'; void charger(); });
</script>

<template>
  <section class="grille">
    <form class="outils" @submit.prevent="payer">
      <h1>Paiements en lot</h1>
      <div class="groupe"><label for="jusqu">Dues jusqu'au</label><input id="jusqu" v-model="jusquAu" type="date" /><button type="button" class="bouton" @click="selectionnerDues">Sélectionner</button></div>
      <div class="groupe"><label for="datep">Date paiement</label><input id="datep" v-model="date" type="date" /></div>
      <div class="groupe actions"><b>{{ choix.length }} facture(s), {{ formater(total) }} $</b><button class="bouton"><Icone nom="crochet" :taille="16" />Payer</button></div>
    </form>
    <div class="defilement">
      <table role="grid" aria-label="Factures à payer">
        <thead><tr><th>Payer</th><th>Date due</th><th>No facture</th><th># Fourn.</th><th>Nom</th><th class="montant">Solde</th></tr></thead>
        <tbody><tr v-for="f in factures" :key="f.no" :class="{ choisie: choix.includes(f.no) }">
          <td role="gridcell"><input v-model="choix" type="checkbox" :value="f.no" :aria-label="`Payer ${f.noFacture}`" /></td>
          <td role="gridcell">{{ f.dateDue }}</td><td role="gridcell">{{ f.noFacture }}</td><td role="gridcell">{{ f.fournisseur }}</td><td role="gridcell">{{ f.nom }}</td><td role="gridcell" class="montant">{{ formater(f.solde) }}</td>
        </tr></tbody>
      </table>
      <p v-if="factures.length === 0" class="vide">Aucune facture à payer.</p>
    </div>
    <footer class="grille-pied"><b role="status">{{ factures.length }} élément(s) trouvé(s)</b></footer>
  </section>
</template>
