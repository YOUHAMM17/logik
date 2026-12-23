<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import AvisRelais from './AvisRelais.vue';
import { ia } from './service.ts';
import { appeler, EDITION } from '../api.ts';
import { avertir } from '../boites.ts';
import { relais } from './relais.ts';
import { DEFAUTS, FICHES_ESSAYABLES, verdictAttendu, type ConstatEssai, type EtapeEssai } from '../../../moteur/ia/testeur.ts';
import { compter } from '../../../moteur/texte.ts';
import type { ReponseIA } from '../../../moteur/ia/contrats.ts';
import type { Defaut } from '../../../moteur/types.ts';

const cle = ref('CAP-03');
const choixDefaut = ref<Defaut | 'aucun' | 'surprise'>('surprise');
const enCours = ref(false);
const etapes = ref<EtapeEssai[]>([]);
const resultat = ref<{ reponse: ReponseIA<ConstatEssai>; defaut: Defaut | null; fiche: string } | null>(null);
const message = ref('');
const fiche = computed(() => FICHES_ESSAYABLES.find((f) => f.id === cle.value)!);
const constat = computed(() => resultat.value?.reponse.donnees ?? null);
/** Le code connaît le défaut caché : lui seul peut noter l'IA. */
const jugement = computed(() => {
  if (!resultat.value || !constat.value) return null;
  const attendu = verdictAttendu(resultat.value.fiche, resultat.value.defaut);
  const { verdict } = constat.value;
  const defaut = DEFAUTS.find((d) => d.cle === resultat.value!.defaut);
  const cache = defaut ? `Défaut caché : ${defaut.titre[0]!.toLowerCase()}${defaut.titre.slice(1)}.${attendu === 'réussi' ? ' Cette fiche ne le touche pas.' : ''}` : "Aucun défaut n'était caché.";
  if (verdict === attendu) return { ok: true, titre: attendu === 'échoué' ? "L'IA a trouvé le défaut" : "L'IA a raison : rien à signaler", cache };
  return { ok: false, titre: verdict === 'non concluant' ? "L'IA n'a pas conclu" : attendu === 'échoué' ? "L'IA est passée à côté du défaut" : 'Fausse alerte', cache };
});

function tirer(): Defaut | null {
  if (choixDefaut.value === 'aucun') return null;
  if (choixDefaut.value !== 'surprise') return choixDefaut.value;
  // Une fois sur deux, on cache le défaut que cette fiche devrait révéler ; sinon rien, pour piéger les fausses alertes.
  const touche = DEFAUTS.find((d) => d.fiches.includes(cle.value));
  return touche && Math.random() < 0.5 ? touche.cle : null;
}
async function lancer(): Promise<void> {
  enCours.value = true;
  etapes.value = [];
  resultat.value = null;
  message.value = '';
  const defaut = tirer();
  try {
    const reponse = await ia.essai(cle.value, defaut, (e) => { etapes.value.push(e); });
    etapes.value = reponse.donnees.etapes;
    resultat.value = { reponse, defaut, fiche: cle.value };
  } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
async function noter(): Promise<void> {
  const { verdict, obtenu } = constat.value!;
  try {
    await appeler('campagne.noter', { fiche: resultat.value!.fiche, statut: verdict === 'non concluant' ? 'bloqué' : verdict, note: `Essai du testeur IA, relu : ${obtenu}`.slice(0, 280) });
    message.value = 'Constat noté dans le tour de roue, à votre nom.';
  } catch (e) { await avertir(e); }
}
const nommer = (o: string) => o.replaceAll('_', ' ').replace('creer', 'créer').replace('detruire', 'détruire').replace('periode', 'période');
const parametres = (p: unknown) => Object.entries(p as object).map(([k, v]) => `${k} : ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', ');
onMounted(() => { document.title = 'Testeur IA | Logik'; });
</script>

<template>
  <section class="document">
    <h1>Testeur IA</h1>
    <p>L'IA exécute une fiche d'essai contre le vrai moteur de Logik, dans une copie isolée. Cachez-y un défaut et voyez si elle le trouve. Elle ne sait pas qu'il existe ; le code, lui, connaît la réponse.</p>
    <AvisRelais />
    <p v-if="EDITION === 'web' && !relais" class="aide">Aucun modèle n'est branché : le testeur IA n'a pas de mode secours.</p>
    <div class="deux larges">
      <form @submit.prevent="lancer">
        <label class="bloc">Fiche d'essai <select v-model="cle" :disabled="enCours"><option v-for="f in FICHES_ESSAYABLES" :key="f.id" :value="f.id">{{ f.id }} - {{ f.titre }}</option></select></label>
        <ol><li v-for="e in fiche.etapes" :key="e">{{ e }}</li></ol>
        <p><b>Résultat attendu :</b> {{ fiche.resultat }}</p>
        <label class="bloc">Défaut caché <select v-model="choixDefaut" :disabled="enCours"><option value="surprise">Surprise : peut-être un, peut-être aucun</option><option value="aucun">Aucun</option><option v-for="d in DEFAUTS" :key="d.cle" :value="d.cle">{{ d.titre }}</option></select></label>
        <button class="bouton principal" :disabled="enCours"><Icone nom="jouer" />{{ enCours ? 'Essai en cours…' : "Lancer l'essai" }}</button>
      </form>
      <div aria-live="polite">
        <template v-if="resultat && constat && jugement">
          <ProvenanceIA :reponse="resultat.reponse" />
          <p class="verdict" :class="constat.verdict === 'réussi' ? 'ok' : constat.verdict === 'échoué' ? 'refus' : 'neutre'"><b>Constat de l'IA : {{ constat.verdict }}</b></p>
          <p><b>Attendu :</b> {{ constat.attendu }}</p>
          <p><b>Obtenu :</b> {{ constat.obtenu }}</p>
          <p class="verdict" :class="jugement.ok ? 'ok' : 'refus'" role="status"><b>{{ jugement.titre }}.</b> {{ jugement.cache }}</p>
          <p v-if="!resultat.defaut" class="commande"><button class="bouton" :disabled="!!message" @click="noter">J'ai relu, noter ce constat dans le tour de roue</button><b v-if="message" class="succes">{{ message }}</b></p>
        </template>
        <p v-else class="vide">{{ enCours ? `L'IA travaille : ${compter(etapes.length, 'geste')}.` : 'Le constat apparaîtra ici, suivi de la vérité.' }}</p>
      </div>
    </div>
    <template v-if="etapes.length">
      <h2>Journal des gestes</h2>
      <p class="aide">Écrit par le code, pas par l'IA : ce qu'elle a demandé, et ce que Logik a répondu.</p>
      <ol class="gestes"><li v-for="(e, i) in etapes" :key="i" :class="{ refuse: !e.accepte }"><b>{{ nommer(e.outil) }}</b> <span>{{ parametres(e.parametres) }}</span><code>{{ e.reponse }}</code></li></ol>
    </template>
  </section>
</template>
