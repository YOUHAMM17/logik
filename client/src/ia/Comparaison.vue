<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import { ia } from './service.ts';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { periodeCourante } from '../session.ts';
import { formater } from '../../../moteur/montants.ts';
import { ajouterJours, libellePeriode } from '../../../moteur/dates.ts';
import type { Comparaison, EcartTransaction, RapportComparable } from '../../../moteur/comparaison.ts';
import { transactionsOubliees } from '../../../moteur/ia/ecarts.ts';
import type { ExplicationEcart, ReponseIA } from '../../../moteur/ia/contrats.ts';

const a = periodeCourante();
// Trois derniers mois : assez pour couvrir les écritures récentes, même au changement d'année.
const de = ajouterJours(`${ajouterJours(`${a}-01`, -1).slice(0, 7)}-01`, -1).slice(0, 7);
const rapport = ref<RapportComparable>('balance');
const resultat = ref<Comparaison | null>(null);
const explication = ref<ReponseIA<ExplicationEcart> | null>(null);
const enCours = ref(false);
const oubliees = computed(() => (resultat.value && explication.value ? transactionsOubliees(resultat.value, explication.value.donnees) : []));
const GENRES: Record<EcartTransaction['genre'], string> = { montant: 'Montant différent', absente_test: 'Absente de Test', absente_acceptation: "Absente d'Acceptation" };

onMounted(() => { document.title = "Comparaison d'environnements | Logik"; });

async function comparer(): Promise<void> {
  explication.value = null;
  try { resultat.value = await appeler('comparaison.executer', { rapport: rapport.value, criteres: { dePeriode: de, aPeriode: a } }); } catch (e) { await avertir(e); }
}
async function expliquer(): Promise<void> {
  enCours.value = true;
  try { explication.value = await ia.ecarts(resultat.value!.rapport, resultat.value!.criteres, resultat.value!); } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
const montant = (v: number | null) => (v === null ? 'absente' : formater(v));
</script>

<template>
  <section class="document">
    <h1>Comparaison d'environnements</h1>
    <p>Le même rapport est produit dans Acceptation et dans Test. Le code trouve les écarts, jusqu'à la transaction. L'IA les explique ensuite, à partir de ces seuls faits.</p>
    <form class="commande" @submit.prevent="comparer">
      <label>Rapport <select v-model="rapport"><option value="balance">Balance de vérification</option><option value="etatResultats">État des résultats</option></select></label>
      <span>{{ libellePeriode(de) }} à {{ libellePeriode(a) }}</span>
      <button class="bouton principal"><Icone nom="recherche" />Comparer</button>
    </form>
    <template v-if="resultat">
      <p class="verdict" :class="resultat.conforme ? 'ok' : 'refus'" role="status">
        <b>{{ resultat.conforme ? 'CONFORME' : 'ÉCARTS DÉTECTÉS' }}</b>
        {{ resultat.comptesVerifies }} comptes, {{ resultat.valeursVerifiees }} valeurs et {{ resultat.transactionsVerifiees }} transactions vérifiés
      </p>
      <p v-for="c in resultat.compensations" :key="c.compte" class="remarque"><b>Faux « conforme » évité.</b> Le compte {{ c.compte }} - {{ c.nom }} affiche le même total des deux côtés, mais {{ c.transactions }} de ses transactions diffèrent.</p>
      <template v-if="!resultat.conforme">
        <h2>Écarts par compte et par colonne</h2>
        <div class="defile"><table class="lignes"><thead><tr><th>Compte</th><th>Colonne</th><th class="montant">Acceptation</th><th class="montant">Test</th><th class="montant">Écart</th></tr></thead>
          <tbody><tr v-for="(c, i) in resultat.colonnes" :key="i"><td>{{ c.compte }} - {{ c.nom }}</td><td>{{ c.colonne }}</td><td class="montant">{{ formater(c.acceptation) }}</td><td class="montant">{{ formater(c.test) }}</td><td class="montant erreur">{{ formater(c.ecart) }}</td></tr></tbody></table></div>
        <h2>Transactions en cause</h2>
        <div class="defile"><table class="lignes"><thead><tr><th># Trans.</th><th>Date</th><th>Compte</th><th>Description</th><th>Constat</th><th class="montant">Acceptation</th><th class="montant">Test</th></tr></thead>
          <tbody><tr v-for="(t, i) in resultat.transactions" :key="i"><td>{{ t.no }}</td><td>{{ t.date }}</td><td>{{ t.compte }}</td><td>{{ t.description }}</td><td>{{ GENRES[t.genre] }}</td><td class="montant">{{ montant(t.acceptation) }}</td><td class="montant">{{ montant(t.test) }}</td></tr></tbody></table></div>
        <button v-if="!explication" class="bouton principal" :disabled="enCours" @click="expliquer"><Icone nom="ia" />{{ enCours ? 'Rédaction en cours…' : 'Expliquer les écarts' }}</button>
      </template>
      <section v-if="explication" class="explication" aria-live="polite">
        <h2>Explication</h2>
        <ProvenanceIA :reponse="explication" />
        <p>{{ explication.donnees.resume }}</p>
        <ul><li v-for="(c, i) in explication.donnees.causes" :key="i"><b>{{ c.compte }}<template v-if="c.transaction">, transaction {{ c.transaction }}</template></b><br />{{ c.explication }}<br /><i>{{ c.verification }}</i></li></ul>
        <p v-if="oubliees.length" class="remarque"><b>Explication incomplète.</b> Transactions en cause non expliquées : {{ oubliees.join(', ') }}.</p>
        <p><b>Prochaine étape :</b> {{ explication.donnees.prochaineEtape }}</p>
      </section>
    </template>
  </section>
</template>
