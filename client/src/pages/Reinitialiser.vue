<script setup lang="ts">
import { onMounted } from 'vue';
import { appeler } from '../api.ts';
import { avertir, demander, informer } from '../boites.ts';
import { chargerContexte, contexte } from '../session.ts';

onMounted(() => { document.title = 'Réinitialiser les données | Logik'; });
async function reinitialiser(): Promise<void> {
  if (await demander('Toutes vos saisies seront remplacées par les données de départ. Continuer ?', 'Réinitialiser', 'Conserver') !== 'Réinitialiser') return;
  try {
    await appeler('donnees.reinitialiser', {});
    await chargerContexte();
    await informer('Les données de démonstration sont rétablies, à jour en date d\'aujourd\'hui.');
  } catch (e) { await avertir(e); }
}
</script>

<template>
  <section class="document etroit">
    <h1>Réinitialiser les données</h1>
    <p>Les données actuelles ont été générées le <b>{{ contexte?.semeLe }}</b>. La réinitialisation régénère treize mois d'activité fictive jusqu'à aujourd'hui, dans les deux environnements.</p>
    <p>À faire avant chaque démonstration : les échéances et les rapports tomberont sur les bonnes dates.</p>
    <button class="bouton principal" @click="reinitialiser">Réinitialiser les données</button>
  </section>
</template>
