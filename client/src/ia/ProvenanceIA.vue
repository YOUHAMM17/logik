<script setup lang="ts">
import type { ReponseIA } from '../../../moteur/ia/contrats.ts';
import Icone from '../composants/Icone.vue';

/** Dit toujours d'où vient une réponse. Une réponse préparée n'est jamais présentée comme une réponse en direct. */
defineProps<{ reponse: ReponseIA<unknown> }>();
const LIBELLES = { direct: "Réponse de l'IA, en direct", enregistre: "Réponse réelle de l'IA, enregistrée", secours: 'Mode secours, aucune IA appelée' };
</script>

<template>
  <p class="provenance" :class="reponse.mode">
    <Icone :nom="reponse.mode === 'secours' ? 'alerte' : 'ia'" :taille="18" />
    <b>{{ LIBELLES[reponse.mode] }}</b>
    <span v-if="reponse.appel">{{ reponse.appel.modele }}{{ reponse.appel.local ? ' (modèle local)' : '' }}, {{ reponse.mode === 'enregistre' ? `le ${reponse.appel.date.slice(0, 10)}, ` : '' }}{{ (reponse.appel.dureeMs / 1000).toFixed(1).replace('.', ',') }} s, {{ reponse.appel.jetonsEntree + reponse.appel.jetonsSortie }} jetons</span>
    <span v-if="reponse.raison">{{ reponse.raison }}</span>
  </p>
</template>
