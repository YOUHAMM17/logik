<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import { ia, qa } from './service.ts';
import { appeler } from '../api.ts';
import { avertir, demander } from '../boites.ts';
import { contexte } from '../session.ts';
import { compter } from '../../../moteur/texte.ts';
import { trouverEcran } from '../../../moteur/menus.ts';
import { PANNES } from '../../../moteur/ia/pannes.ts';
import type { BilanCampagne, RapportQA, ReponseIA } from '../../../moteur/ia/contrats.ts';
import type { Reponse } from '../../../moteur/index.ts';
import type { StatutEssai } from '../../../moteur/types.ts';

const donnees = ref<Reponse<'campagne.lire'> | null>(null);
const vue = ref<'toutes' | 'restantes' | 'miennes'>('restantes');
const ouverte = ref<string | null>(null);
const note = ref('');
const rapports = ref<RapportQA[]>([]);
const rapport = ref('');
const message = ref('');
const bilan = ref<ReponseIA<BilanCampagne> | null>(null);
const enRedaction = ref(false);
const peutImporter = computed(() => contexte.value?.utilisateur.role === 'admin');
const peutFermer = computed(() => contexte.value?.utilisateur.role !== 'commis');

const campagne = computed(() => donnees.value?.campagnes[0]);
const s = computed(() => campagne.value!.statistiques);
const segments = computed(() => [
  { cle: 'reussi', titre: 'Réussies', n: s.value.reussies }, { cle: 'echoue', titre: 'En échec', n: s.value.echouees },
  { cle: 'bloque', titre: 'Bloquées', n: s.value.bloquees }, { cle: 'a-faire', titre: 'À faire', n: s.value.aFaire },
]);
const visibles = computed(() => {
  const c = campagne.value!;
  return c.fiches.filter((f) => vue.value === 'toutes' || (vue.value === 'restantes' ? c.resultats[f.id]?.statut !== 'réussi' : c.attributions[f.id] === contexte.value?.utilisateur.code));
});
const STATUTS: Record<StatutEssai, { classe: string; icone: 'crochet' | 'fermer' | 'alerte' }> = {
  réussi: { classe: 'succes', icone: 'crochet' }, échoué: { classe: 'erreur', icone: 'fermer' }, bloqué: { classe: 'attention', icone: 'alerte' },
};
const libellePanne = (r: RapportQA) => PANNES.find((p) => p.cle === r.panneSimulee)?.titre ?? 'Aucune panne';

async function charger(): Promise<void> { donnees.value = await appeler('campagne.lire', {}); }
async function agir(action: () => Promise<unknown>): Promise<void> {
  try { await action(); bilan.value = null; await charger(); } catch (e) { await avertir(e); }
}
function basculer(id: string): void { ouverte.value = ouverte.value === id ? null : id; note.value = campagne.value!.resultats[id]?.note ?? ''; }
const noter = (fiche: string, statut: StatutEssai | 'à faire') => agir(async () => { await appeler('campagne.noter', { fiche, statut, note: note.value }); ouverte.value = null; });
const attribuer = (fiche: string, e: Event) => agir(() => appeler('campagne.attribuer', { fiche, utilisateur: (e.target as HTMLSelectElement).value }));
const importer = () => agir(async () => {
  const r = rapports.value.find((x) => x.id === rapport.value)!;
  const { mises, conservees, incompletes } = await qa.verser(r);
  message.value = `${compter(mises, 'fiche mise', 'fiches mises')} à jour.${conservees ? ` ${compter(conservees, 'constat')} de testeur ${conservees > 1 ? 'conservés' : 'conservé'}.` : ''}${incompletes ? ` ${compter(incompletes, 'fiche laissée', 'fiches laissées')} à faire : tous leurs tests n'ont pas tourné.` : ''}`;
});
async function rediger(): Promise<void> {
  enRedaction.value = true;
  try { bilan.value = await ia.bilan(campagne.value!); } catch (e) { await avertir(e); } finally { enRedaction.value = false; }
}
async function cloturer(): Promise<void> {
  const [majeure, mineure] = campagne.value!.version.split('.').map(Number) as [number, number];
  const suivante = `${majeure}.${mineure + 1}`;
  if (await demander(`Fermer la campagne ${campagne.value!.version} et ouvrir la ${suivante} ?`, 'Fermer la campagne', 'Annuler') !== 'Fermer la campagne') return;
  await agir(async () => { await appeler('campagne.cloturer', { version: suivante }); message.value = `Campagne ${suivante} ouverte.`; vue.value = 'restantes'; });
}
onMounted(async () => {
  document.title = 'Tour de roue | Logik';
  try {
    await charger();
    if (peutImporter.value) rapports.value = await qa.rapports();
    rapport.value = (rapports.value.find((r) => !r.panneSimulee) ?? rapports.value[0])?.id ?? '';
  } catch (e) { await avertir(e); }
});
</script>

<template>
  <section v-if="campagne && donnees" class="document">
    <h1>Tour de roue, version {{ campagne.version }}</h1>
    <p>La liste des essais à refaire avant chaque mise en production. Les tests automatisés cochent les fiches répétitives ; les personnes gardent le jugement.</p>

    <p class="verdict avis-version" :class="{ prêt: 'ok', 'à risque': 'refus', 'en cours': 'neutre' }[campagne.avis.verdict]" role="status"><b>Avis : {{ campagne.avis.verdict }}.</b>{{ campagne.avis.raisons.join('. ') }}.</p>
    <div class="avancement" role="img" :aria-label="segments.map((x) => `${x.titre} : ${x.n}`).join(', ')"><span v-for="x in segments.filter((y) => y.n)" :key="x.cle" :class="x.cle" :style="{ flexGrow: x.n }" :title="`${x.titre} : ${x.n}`" /></div>
    <ul class="legende-avancement"><li v-for="x in segments" :key="x.cle"><i :class="x.cle" />{{ x.titre }} <b>{{ x.n }}</b></li></ul>
    <dl class="chiffres">
      <div><dd>{{ s.automatisables }} / {{ s.total }}</dd><dt>fiches couvertes par un test automatisé</dt></div>
      <div><dd>{{ s.minutesEpargnees }} min</dd><dt>d'essais manuels évités, selon les durées estimées des fiches</dt></div>
      <div><dd>{{ s.minutesRestantes }} min</dd><dt>de travail restant, si tout se fait à la main</dt></div>
    </dl>

    <form v-if="peutImporter" class="commande importer" @submit.prevent="importer">
      <label>Exécution du Centre QA <select v-model="rapport"><option v-for="r in rapports" :key="r.id" :value="r.id">{{ libellePanne(r) }}, version {{ r.version ?? 'inconnue' }}, {{ r.date.slice(0, 10) }}</option></select></label>
      <button class="bouton principal" :disabled="!rapport"><Icone nom="echange" />Verser les résultats</button>
      <b v-if="message" class="succes">{{ message }}</b>
    </form>
    <p v-if="rapports.length === 0 && peutImporter" class="aide">Aucune exécution à verser. Lancez d'abord la suite dans le <RouterLink to="/page/centreQA">Centre QA</RouterLink>.</p>

    <h2>Fiches d'essai</h2>
    <div class="choix" role="group" aria-label="Fiches affichées"><button v-for="[k, t] in ([['restantes', 'À terminer'], ['miennes', 'Mes fiches'], ['toutes', 'Toutes']] as const)" :key="k" type="button" class="bouton" :aria-pressed="vue === k" @click="vue = k">{{ t }}</button></div>
    <div class="defile"><table class="lignes essais">
      <thead><tr><th>Fiche</th><th>Écran</th><th>Priorité</th><th>Résultat</th><th>Testeur</th></tr></thead>
      <tbody>
        <template v-for="f in visibles" :key="f.id">
          <tr>
            <td><button type="button" class="lien" :aria-expanded="ouverte === f.id" @click="basculer(f.id)"><b>{{ f.id }}</b> {{ f.titre }}</button></td>
            <td>{{ trouverEcran(f.pgm)?.element.libelle }}</td><td>{{ f.priorite }}</td>
            <td><span v-if="campagne.resultats[f.id]" class="resultat-essai" :class="STATUTS[campagne.resultats[f.id]!.statut].classe"><Icone :nom="STATUTS[campagne.resultats[f.id]!.statut].icone" :taille="16" />{{ campagne.resultats[f.id]!.statut }} <small>({{ campagne.resultats[f.id]!.mode === 'auto' ? 'automatique' : campagne.resultats[f.id]!.par }})</small></span><span v-else>à faire</span></td>
            <td><small v-if="f.tests.length && !campagne.attributions[f.id]">Playwright</small><select v-else :value="campagne.attributions[f.id] ?? ''" :aria-label="`Testeur de ${f.id}`" @change="attribuer(f.id, $event)"><option value="">Personne</option><option v-for="t in donnees.testeurs" :key="t.code" :value="t.code">{{ t.nom }}</option></select></td>
          </tr>
          <tr v-if="ouverte === f.id" class="detail-essai"><td colspan="5">
            <p>{{ f.preconditions }} Environ {{ f.minutes }} minutes.</p>
            <ol><li v-for="e in f.etapes" :key="e">{{ e }}</li></ol><p><b>Résultat attendu :</b> {{ f.resultat }}</p>
            <p v-if="f.tests.length"><b>Couverte par :</b> {{ f.tests.join(' ; ') }}</p>
            <div class="commande"><label>Note <input v-model="note" class="long" maxlength="300" /></label>
              <button type="button" class="bouton" @click="noter(f.id, 'réussi')"><Icone nom="crochet" :taille="16" />Réussi</button><button type="button" class="bouton" @click="noter(f.id, 'échoué')"><Icone nom="fermer" :taille="16" />Échoué</button><button type="button" class="bouton" @click="noter(f.id, 'bloqué')"><Icone nom="alerte" :taille="16" />Bloqué</button>
              <button v-if="campagne.resultats[f.id]" type="button" class="bouton" @click="noter(f.id, 'à faire')">Remettre à faire</button></div>
          </td></tr>
        </template>
      </tbody>
    </table></div>
    <p v-if="visibles.length === 0" class="vide">{{ vue === 'miennes' ? 'Aucune fiche ne vous est attribuée.' : 'Toutes les fiches sont réussies.' }}</p>

    <h2>Décision</h2>
    <div class="commande"><button class="bouton principal" :disabled="enRedaction" @click="rediger"><Icone nom="ia" />{{ enRedaction ? 'Rédaction en cours…' : 'Rédiger le bilan' }}</button><button class="bouton" :disabled="!peutFermer || campagne.avis.verdict !== 'prêt'" @click="cloturer"><Icone nom="crochet" :taille="16" />Fermer la campagne</button></div>
    <article v-if="bilan" class="explication bilan"><ProvenanceIA :reponse="bilan" /><h3>{{ bilan.donnees.titre }}</h3><ul><li v-for="f in bilan.donnees.faits" :key="f">{{ f }}</li></ul>
      <template v-if="bilan.donnees.risques.length"><h3>Risques</h3><ul><li v-for="r in bilan.donnees.risques" :key="r">{{ r }}</li></ul></template><p><b>{{ bilan.donnees.recommandation }}</b></p></article>

    <h2>Part automatisée, d'une version à l'autre</h2>
    <p class="aide">Les campagnes 1.0 et 1.1 sont des exemples fictifs.</p>
    <div class="defile"><table class="lignes"><thead><tr><th>Version</th><th>Période</th><th>Fiches vérifiées par un test</th><th class="montant">Part</th></tr></thead>
      <tbody><tr v-for="c in donnees.campagnes" :key="c.id"><td>{{ c.version }}</td><td>{{ c.ouverteLe }} au {{ c.fermeeLe ?? '…' }}</td><td><span class="part"><i :style="{ width: `${(c.statistiques.auto / c.statistiques.total) * 100}%` }" /></span></td><td class="montant">{{ c.statistiques.auto }} / {{ c.statistiques.total }}</td></tr></tbody></table></div>
  </section>
</template>
