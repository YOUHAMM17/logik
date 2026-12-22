<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import ListeControles from './ListeControles.vue';
import { ia, qa, type EtatQA } from './service.ts';
import { EDITION, requete } from '../api.ts';
import { avertir } from '../boites.ts';
import { relais } from './relais.ts';
import { FICHES } from '../../../moteur/fiches.ts';
import { TESTS_SECOURS, verifierCode } from '../../../moteur/ia/essais.ts';
import type { RapportQA, ReponseIA, TestGenere } from '../../../moteur/ia/contrats.ts';

/** Sans IA, seules les fiches préparées ont un test à montrer. */
const choix = computed(() => (EDITION === 'web' && !relais.value ? FICHES.filter((f) => TESTS_SECOURS[f.id]) : FICHES));
const cle = ref(choix.value[0]!.id);
const fiche = computed(() => FICHES.find((f) => f.id === cle.value)!);
const reponse = ref<ReponseIA<TestGenere> | null>(null);
const code = ref('');
const enCours = ref(false);
const relu = ref(false);
const etat = ref<EtatQA | null>(null);
const resultat = ref<RapportQA | null>(null);
const controles = computed(() => (code.value ? verifierCode(code.value) : []));
const pret = computed(() => relu.value && controles.value.every((c) => c.ok));

onMounted(() => { document.title = 'Générateur de tests | Logik'; });
watch(cle, () => { reponse.value = null; code.value = ''; relu.value = false; resultat.value = null; });
watch(code, () => { relu.value = false; resultat.value = null; });

async function generer(): Promise<void> {
  enCours.value = true;
  try { reponse.value = await ia.generer(cle.value); code.value = reponse.value.donnees.code; } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
/** L'approbation humaine écrit le fichier, puis lance ce test sur la copie isolée. */
async function approuver(): Promise<void> {
  try {
    await requete('tests/approuver', { fiche: cle.value, code: code.value });
    etat.value = await qa.lancer(null, cle.value);
    const { id } = etat.value;
    while (etat.value.enCours) { await new Promise((r) => setTimeout(r, 700)); etat.value = await qa.etat(); }
    resultat.value = (await qa.rapports()).find((r) => r.id === id) ?? null;
    if (!resultat.value) throw new Error("L'exécution n'a produit aucun rapport.");
  } catch (e) { await avertir(e); } finally { etat.value = null; }
}
</script>

<template>
  <section class="document">
    <h1>Générateur de tests</h1>
    <p>Une fiche d'essai manuelle devient un test Playwright. L'IA rédige, le code contrôle, vous relisez et approuvez.</p>
    <div class="deux larges">
      <div>
        <label class="bloc">Fiche d'essai <select v-model="cle"><option v-for="f in choix" :key="f.id" :value="f.id">{{ f.id }} - {{ f.titre }}</option></select></label>
        <dl class="fiche-lue"><dt>Écran</dt><dd>{{ fiche.pgm }}</dd><dt>Priorité</dt><dd>{{ fiche.priorite }}</dd><dt>Conditions</dt><dd>{{ fiche.preconditions }}</dd></dl>
        <ol><li v-for="e in fiche.etapes" :key="e">{{ e }}</li></ol>
        <p><b>Résultat attendu :</b> {{ fiche.resultat }}</p>
        <button class="bouton principal" :disabled="enCours" @click="generer"><Icone nom="ia" />{{ enCours ? 'Rédaction en cours…' : 'Générer le test' }}</button>
      </div>
      <div v-if="reponse">
        <ProvenanceIA :reponse="reponse" />
        <h2>Couverture de la fiche</h2>
        <ul><li v-for="c in reponse.donnees.couverture" :key="c.etape"><b>{{ c.etape }}</b> : {{ c.assertion }}</li></ul>
        <p v-for="h in reponse.donnees.hypotheses" :key="h" class="remarque">Hypothèse : {{ h }}</p>
        <h2>Contrôles du code</h2>
        <ListeControles :controles="controles" />
      </div>
      <p v-else class="vide">Le test et ses contrôles apparaîtront ici.</p>
    </div>
    <template v-if="reponse">
      <h2>Test proposé</h2>
      <textarea v-model="code" class="code" :rows="code.split('\n').length + 1" spellcheck="false" aria-label="Code du test" />
      <template v-if="EDITION === 'locale'">
        <label class="case"><input v-model="relu" type="checkbox" /> J'ai relu ce code et j'autorise son exécution sur ce poste.</label>
        <button class="bouton principal" :disabled="!pret || !!etat" @click="approuver"><Icone nom="jouer" />{{ etat ? 'Exécution en cours…' : 'Approuver et exécuter' }}</button>
        <p v-if="resultat" class="verdict" :class="resultat.echecs.length ? 'refus' : 'ok'" role="status"><b>{{ resultat.echecs.length ? 'ÉCHEC' : 'RÉUSSI' }}</b> {{ resultat.echecs[0]?.message ?? `Test exécuté en ${(resultat.dureeMs / 1000).toFixed(1).replace('.', ',')} s. Il fait maintenant partie de « npm run test:e2e ».` }}</p>
      </template>
      <p v-else class="aide">L'exécution demande l'édition locale.{{ reponse.mode === 'secours' ? ' Ce test préparé a été exécuté avec succès avant la publication.' : " Ce test n'a pas été exécuté : il reste à relire." }}</p>
    </template>
  </section>
</template>
