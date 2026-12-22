<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { compter } from '../../../moteur/texte.ts';
import Icone from '../composants/Icone.vue';
import { enVisite, etapesPermises, VISITES } from '../visites.ts';

const visites = computed(() => VISITES.map((v) => ({ ...v, etapes: etapesPermises(v), ecartees: v.etapes.length - etapesPermises(v).length })));
onMounted(() => { document.title = 'Visites guidées | Logik'; });
</script>

<template>
  <section class="document">
    <h1>Visites guidées</h1>
    <p>Choisissez votre métier. La visite ouvre les bons écrans dans l'ordre et vous laisse essayer. Vous pouvez la quitter à tout moment.</p>
    <ul class="visites">
      <li v-for="v in visites" :key="v.cle"><h2>{{ v.metier }}</h2><p>{{ v.promesse }}</p><small>{{ compter(v.etapes.length, 'étape') }}, environ {{ v.minutes }} minutes<template v-if="v.ecartees">. {{ compter(v.ecartees, 'étape écartée', 'étapes écartées') }} : votre profil n'a pas accès à ces écrans</template></small>
        <button class="bouton principal" :aria-label="`Commencer la visite ${v.metier}`" @click="enVisite = { visite: v, etape: 0 }"><Icone nom="jouer" />Commencer</button></li>
    </ul>
  </section>
</template>
