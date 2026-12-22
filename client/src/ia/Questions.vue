<script setup lang="ts">
import { onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import TableSource from '../composants/TableSource.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import { ia } from './service.ts';
import { EDITION } from '../api.ts';
import { relais } from './relais.ts';
import AvisRelais from './AvisRelais.vue';
import { avertir } from '../boites.ts';
import { montantsSansSource, QUESTIONS } from '../../../moteur/ia/questions.ts';
import type { ReponseIA, ReponseQuestion } from '../../../moteur/ia/contrats.ts';

interface Echange { id: number; question: string; reponse: ReponseIA<ReponseQuestion>; douteux: string[] }
const texte = ref('');
const echanges = ref<Echange[]>([]);
const enCours = ref(false);

async function poser(question: string): Promise<void> {
  if (enCours.value || !question.trim()) return;
  enCours.value = true;
  try {
    const reponse = await ia.question(question.trim());
    // Une réponse programmée additionne parfois plusieurs lignes : ses totaux sont sûrs, sans figurer tels quels.
    const douteux = reponse.mode === 'secours' ? [] : montantsSansSource(reponse.donnees.reponse, reponse.donnees.sources);
    echanges.value.unshift({ id: echanges.value.length, question: question.trim(), reponse, douteux });
    texte.value = '';
  } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
onMounted(() => { document.title = 'Questions à Logik | Logik'; });
</script>

<template>
  <section class="document">
    <h1>Questions à Logik</h1>
    <p>Posez une question sur les données de la compagnie. La réponse est accompagnée des tableaux consultés, et Logik ne lit que ce que votre profil a le droit de voir.</p>
    <form class="question" @submit.prevent="poser(texte)">
      <input v-model="texte" aria-label="Votre question" maxlength="500" placeholder="Votre question" />
      <button class="bouton principal" :disabled="enCours || !texte.trim()"><Icone nom="ia" />{{ enCours ? 'Recherche en cours…' : 'Demander' }}</button>
    </form>
    <div class="suggestions"><button v-for="q in QUESTIONS" :key="q.cle" type="button" class="bouton" :disabled="enCours" @click="poser(q.question)"><small>{{ q.metier }}</small>{{ q.question }}</button></div>
    <AvisRelais />
    <p v-if="EDITION === 'web' && !relais && echanges.length === 0" class="aide">Pour le moment, ces six questions reçoivent une réponse calculée sur vos données de démonstration.</p>
    <article v-for="e in echanges" :key="e.id" class="echange">
      <h2>{{ e.question }}</h2>
      <ProvenanceIA :reponse="e.reponse" />
      <p class="reponse">{{ e.reponse.donnees.reponse }}</p>
      <p v-if="e.douteux.length" class="alertes-ia">Montants absents des tableaux consultés, à vérifier : {{ e.douteux.join(' ; ') }}</p>
      <p v-if="e.reponse.donnees.sources.length === 0" class="alertes-ia">Aucune donnée consultée : ne vous fiez pas à cette réponse.</p>
      <h3 v-else>Tableaux consultés</h3>
      <TableSource v-for="(s, i) in e.reponse.donnees.sources" :key="i" :source="s" />
    </article>
  </section>
</template>
