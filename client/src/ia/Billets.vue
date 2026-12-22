<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import ListeControles from './ListeControles.vue';
import AvisRelais from './AvisRelais.vue';
import { ia } from './service.ts';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { BILLETS, verifierAnalyse, type Billet } from '../../../moteur/ia/billets.ts';
import type { AnalyseBillet, ReponseIA } from '../../../moteur/ia/contrats.ts';

const choisi = ref<Billet | null>(BILLETS[0]!);
const texte = ref(BILLETS[0]!.texte);
const reponse = ref<ReponseIA<AnalyseBillet> | null>(null);
const courriel = ref('');
const enCours = ref(false);
const message = ref('');
const analyse = computed(() => reponse.value?.donnees ?? null);
/** Les contrôles portent sur le texte tel que corrigé, pas sur la proposition d'origine. */
const controles = computed(() => (analyse.value ? verifierAnalyse({ ...analyse.value, reponse: courriel.value }, texte.value) : []));

function choisir(b: Billet): void { choisi.value = b; texte.value = b.texte; reponse.value = null; message.value = ''; }
async function analyser(): Promise<void> {
  enCours.value = true;
  message.value = '';
  try { reponse.value = await ia.billet(texte.value); courriel.value = reponse.value.donnees.reponse; } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
async function copier(): Promise<void> {
  try { await navigator.clipboard.writeText(courriel.value); message.value = 'Réponse copiée.'; } catch { message.value = 'Copie refusée par le navigateur : sélectionnez le texte.'; }
}
async function transmettre(): Promise<void> {
  const a = analyse.value!;
  try {
    const f = await appeler('campagne.ajouterFiche', { ...a.fiche!, pgm: a.pgm!, origine: texte.value === choisi.value?.texte ? choisi.value.numero : 'sans numéro' });
    message.value = `Fiche ${f.id} ajoutée au tour de roue.`;
  } catch (e) { await avertir(e); }
}
onMounted(() => { document.title = 'Billets de soutien | Logik'; });
</script>

<template>
  <section class="document">
    <h1>Billets de soutien</h1>
    <p>L'IA lit le billet, propose une cause et prépare la réponse. Vous corrigez et vous envoyez. Un vrai défaut part à la QA sous forme de fiche d'essai.</p>
    <AvisRelais />
    <div class="suggestions"><button v-for="b in BILLETS" :key="b.cle" type="button" class="bouton" :aria-pressed="choisi?.cle === b.cle" @click="choisir(b)"><small>{{ b.numero }}, version {{ b.version }}</small>{{ b.sujet }}</button></div>
    <div class="deux larges">
      <div>
        <label class="bloc">Texte du billet <textarea v-model="texte" rows="9" @input="reponse = null" /></label>
        <button class="bouton principal" :disabled="enCours || !texte.trim()" @click="analyser"><Icone nom="ia" />{{ enCours ? 'Analyse en cours…' : 'Analyser le billet' }}</button>
      </div>
      <div v-if="reponse && analyse">
        <ProvenanceIA :reponse="reponse" />
        <p><span class="etiquette-cat">{{ analyse.categorie }}</span> <span class="etiquette-cat" :data-gravite="analyse.gravite">Gravité {{ analyse.gravite.toLowerCase() }}</span></p>
        <p>{{ analyse.resume }}</p>
        <template v-if="analyse.aDemander.length"><h2>À demander au client</h2><ul><li v-for="q in analyse.aDemander" :key="q">{{ q }}</li></ul></template>
        <h2>Contrôles</h2><ListeControles :controles="controles" />
      </div>
      <p v-else class="vide">L'analyse apparaîtra ici.</p>
    </div>
    <template v-if="analyse">
      <h2>Réponse proposée</h2>
      <textarea v-model="courriel" class="courriel" :rows="Math.min(16, courriel.split('\n').length + 5)" aria-label="Réponse au client" />
      <div class="commande"><button class="bouton" @click="copier"><Icone nom="copier" :taille="16" />Copier la réponse</button>
        <button v-if="analyse.fiche && analyse.pgm" class="bouton principal" @click="transmettre"><Icone nom="fleche" />Transmettre à la QA</button>
        <b v-if="message" class="succes" role="status">{{ message }}</b></div>
      <template v-if="analyse.fiche"><h2>Fiche d'essai qui sera transmise</h2><p><b>{{ analyse.fiche.titre }}</b></p><ol><li v-for="e in analyse.fiche.etapes" :key="e">{{ e }}</li></ol><p><b>Résultat attendu :</b> {{ analyse.fiche.resultat }}</p></template>
    </template>
  </section>
</template>
