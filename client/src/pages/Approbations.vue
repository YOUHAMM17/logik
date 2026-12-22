<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { ouvrirFenetre } from '../fenetres.ts';
import { formater } from '../../../moteur/montants.ts';
import { SEUIL_APPROBATION } from '../../../moteur/cap.ts';
import type { Reponse } from '../../../moteur/index.ts';

const router = useRouter();
const factures = ref<Reponse<'facturesCap.aApprouver'>>([]);
const choix = ref<number | null>(null);
const motif = ref('');
const message = ref('');

async function charger(): Promise<void> {
  try { factures.value = await appeler('facturesCap.aApprouver', {}); choix.value = null; motif.value = ''; } catch (e) { await avertir(e); }
}
async function decider(accord: boolean): Promise<void> {
  const no = choix.value;
  if (no === null) return;
  try {
    const f = accord ? await appeler('facturesCap.approuver', { no }) : await appeler('facturesCap.refuser', { no, motif: motif.value });
    message.value = accord ? `Facture ${f.noFacture} approuvée : elle peut maintenant être payée.` : `Facture ${f.noFacture} refusée et annulée par écriture inverse.`;
    await charger();
  } catch (e) { await avertir(e); }
}
onMounted(() => { document.title = 'Approbation des factures | Logik'; void charger(); });
</script>

<template>
  <section class="grille">
    <form class="outils" @submit.prevent="decider(true)">
      <h1>Approbation des factures</h1>
      <div class="groupe"><label for="motif">Motif du refus</label><input id="motif" v-model="motif" class="long" maxlength="120" /></div>
      <div class="groupe actions">
        <button type="button" class="bouton" :disabled="choix === null" @click="decider(false)"><Icone nom="fermer" :taille="16" />Refuser</button>
        <button class="bouton" :disabled="choix === null"><Icone nom="crochet" :taille="16" />Approuver</button>
      </div>
    </form>
    <div class="defilement">
      <p class="mode-emploi">Une facture de {{ formater(SEUIL_APPROBATION) }} $ ou plus exige l'accord d'une autre personne que celle qui l'a saisie. <b v-if="message" class="succes" role="status">{{ message }}</b></p>
      <table v-if="factures.length" role="grid" aria-label="Factures à approuver">
        <thead><tr><th>Date</th><th>No facture</th><th># Fourn.</th><th>Nom</th><th>Commentaire</th><th>Saisie par</th><th class="montant">Montant total</th></tr></thead>
        <tbody><tr v-for="f in factures" :key="f.no" tabindex="0" :class="{ choisie: choix === f.no }" :aria-selected="choix === f.no" @click="choix = f.no" @focus="choix = f.no" @dblclick="ouvrirFenetre(router, `/fiche/factureCap/${f.no}`)">
          <td role="gridcell">{{ f.date }}</td><td role="gridcell">{{ f.noFacture }}</td><td role="gridcell">{{ f.fournisseur }}</td><td role="gridcell">{{ f.nom }}</td><td role="gridcell">{{ f.lignes[0]?.commentaire }}</td><td role="gridcell">{{ f.creePar }}</td><td role="gridcell" class="montant">{{ formater(f.total) }}</td>
        </tr></tbody>
      </table>
      <p v-else class="vide">Aucune facture en attente.</p>
    </div>
    <footer class="grille-pied"><b>{{ factures.length }} élément(s) trouvé(s)</b></footer>
  </section>
</template>
