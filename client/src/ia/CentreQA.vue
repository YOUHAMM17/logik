<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import { ia, qa, type EtatQA } from './service.ts';
import { EDITION } from '../api.ts';
import { avertir } from '../boites.ts';
import { LIBELLES_CATEGORIE, type RapportQA, type ReponseIA, type Triage } from '../../../moteur/ia/contrats.ts';
import { compter } from '../../../moteur/texte.ts';
import { PANNES } from '../../../moteur/ia/pannes.ts';

const rapports = ref<RapportQA[]>([]);
const choisi = ref<string | null>(null);
const panne = ref('');
const etat = ref<EtatQA | null>(null);
const triage = ref<ReponseIA<Triage> | null>(null);
const enTri = ref(false);
const rapport = computed(() => rapports.value.find((r) => r.id === choisi.value) ?? null);
const reussis = computed(() => rapport.value?.tests.filter((t) => t.statut === 'réussi').length ?? 0);
const libellePanne = (cle: string | null) => PANNES.find((p) => p.cle === cle)?.titre ?? 'Aucune panne';
let minuterie = 0;

async function charger(selection?: string | null): Promise<void> {
  try { rapports.value = await qa.rapports(); } catch (e) { await avertir(e); }
  choisir(selection ?? rapports.value[0]?.id ?? null);
}
function choisir(id: string | null): void { choisi.value = id; triage.value = null; }

async function lancer(): Promise<void> {
  try { etat.value = await qa.lancer(panne.value || null, null); suivre(); } catch (e) { await avertir(e); }
}
function suivre(): void {
  minuterie = window.setTimeout(async () => {
    try {
      etat.value = await qa.etat();
      if (etat.value.enCours) suivre(); else await charger(etat.value.dernier);
    } catch (e) { etat.value = null; await avertir(e); }
  }, 700);
}
async function trier(): Promise<void> {
  enTri.value = true;
  try { triage.value = await ia.triage(rapport.value!); } catch (e) { await avertir(e); } finally { enTri.value = false; }
}
const verdictIA = (test: string) => triage.value?.donnees.verdicts.find((v) => v.test === test);

onMounted(async () => {
  document.title = 'Centre QA | Logik';
  await charger();
  if (EDITION === 'locale') { etat.value = await qa.etat().catch(() => null); if (etat.value?.enCours) suivre(); }
});
onBeforeUnmount(() => clearTimeout(minuterie));
</script>

<template>
  <section class="document">
    <h1>Centre QA</h1>
    <p>Playwright exécute la suite sur une copie isolée de l'application, où l'on peut injecter une panne. Le tri dit ensuite s'il faut corriger l'application, le test, ou simplement se reconnecter.</p>
    <form v-if="EDITION === 'locale'" class="commande" @submit.prevent="lancer">
      <label>Panne à simuler <select v-model="panne" :disabled="etat?.enCours"><option value="">Aucune</option><option v-for="p in PANNES" :key="p.cle" :value="p.cle">{{ p.titre }}</option></select></label>
      <button class="bouton principal" :disabled="etat?.enCours"><Icone nom="jouer" />{{ etat?.enCours ? 'Exécution en cours…' : 'Lancer la suite' }}</button>
      <span v-if="etat?.enCours" role="status"><progress :value="etat.termines" :max="etat.total || 1" /> {{ etat.termines }} / {{ etat.total || '…' }}</span>
    </form>
    <p v-else class="provenance enregistre"><Icone nom="alerte" :taille="18" /><b>Exécutions réelles, enregistrées.</b><span>Un site statique ne peut pas lancer Playwright. L'édition locale les exécute devant vous.</span></p>

    <div class="executions" role="tablist" aria-label="Exécutions">
      <button v-for="r in rapports" :key="r.id" role="tab" :aria-selected="r.id === choisi" @click="choisir(r.id)">
        <b>{{ libellePanne(r.panneSimulee) }}</b><span :class="r.echecs.length ? 'erreur' : 'succes'">{{ r.echecs.length ? compter(r.echecs.length, 'échec') : 'Tout est vert' }}</span><small>{{ new Date(r.date).toLocaleString('fr-CA', { dateStyle: 'short', timeStyle: 'short' }) }}</small>
      </button>
    </div>
    <p v-if="rapports.length === 0" class="vide">Aucune exécution pour le moment. Lancez la suite pour voir un premier rapport.</p>

    <template v-if="rapport">
      <p class="verdict" :class="rapport.echecs.length ? 'refus' : 'ok'"><b>{{ reussis }} / {{ rapport.tests.length }} réussis</b> {{ (rapport.dureeMs / 1000).toFixed(1).replace('.', ',') }} s. {{ rapport.regles.synthese }}</p>
      <template v-if="rapport.echecs.length">
        <p class="aide">Le tri reçoit le message d'erreur et l'état de la page. Il ne sait jamais quelle panne a été simulée.</p>
        <button v-if="!triage" class="bouton principal" :disabled="enTri" @click="trier"><Icone nom="ia" />{{ enTri ? 'Tri en cours…' : "Demander l'avis de l'IA" }}</button>
        <template v-else><ProvenanceIA :reponse="triage" /><p v-if="triage.mode !== 'secours'"><b>{{ triage.donnees.synthese }}</b></p><p v-else>Les règles locales, ci-dessous, tiennent lieu d'avis.</p></template>
        <article v-for="(e, i) in rapport.echecs" :key="e.test" class="echec">
          <h2>{{ e.test }}</h2>
          <div class="deux larges">
            <div>
              <p><span class="etiquette-cat" :data-categorie="rapport.regles.verdicts[i]!.categorie">{{ LIBELLES_CATEGORIE[rapport.regles.verdicts[i]!.categorie] }}</span> selon les règles</p>
              <p>{{ rapport.regles.verdicts[i]!.justification }}</p><p><b>À faire :</b> {{ rapport.regles.verdicts[i]!.action }}</p>
              <div v-if="triage && triage.mode !== 'secours' && verdictIA(e.test)" class="explication">
                <p><span class="etiquette-cat" :data-categorie="verdictIA(e.test)!.categorie">{{ LIBELLES_CATEGORIE[verdictIA(e.test)!.categorie] }}</span> selon l'IA<b v-if="verdictIA(e.test)!.categorie !== rapport.regles.verdicts[i]!.categorie">, en désaccord avec les règles</b></p>
                <p>{{ verdictIA(e.test)!.justification }}</p><p><b>À faire :</b> {{ verdictIA(e.test)!.action }}</p>
              </div>
              <details><summary>Message brut de Playwright</summary><pre>{{ e.message }}</pre></details>
              <details v-if="e.preuves"><summary>Preuves recueillies</summary><pre>{{ JSON.stringify(e.preuves, null, 2) }}</pre></details>
            </div>
            <a v-if="e.capture" :href="qa.capture(e.capture)" target="_blank" rel="noopener"><img :src="qa.capture(e.capture)" :alt="`Écran au moment de l'échec : ${e.test}`" loading="lazy" /></a>
          </div>
        </article>
      </template>
      <h2>Tests exécutés</h2>
      <div class="defile"><table class="lignes"><thead><tr><th>Test</th><th>Résultat</th><th class="montant">Durée</th></tr></thead>
        <tbody><tr v-for="t in rapport.tests" :key="t.titre"><td>{{ t.titre }}</td><td :class="t.statut === 'échoué' ? 'erreur' : t.statut === 'réussi' ? 'succes' : ''">{{ t.statut }}</td><td class="montant">{{ (t.dureeMs / 1000).toFixed(1).replace('.', ',') }} s</td></tr></tbody></table></div>
    </template>
  </section>
</template>
