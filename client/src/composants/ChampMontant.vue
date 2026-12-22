<script setup lang="ts">
import { ref, watch } from 'vue';
import { formater, lireMontant } from '../../../moteur/montants.ts';

/** Champ monétaire : le modèle est en cents, l'affichage en « 1 234,56 ». */
const modele = defineModel<number>({ required: true });
defineProps<{ lectureSeule?: boolean }>();
const texte = ref(formater(modele.value));
const invalide = ref(false);

watch(modele, (v) => { texte.value = formater(v); });

function valider(): void {
  const lu = lireMontant(texte.value === '' ? '0' : texte.value);
  invalide.value = lu === null;
  if (lu === null) return;
  modele.value = lu;
  texte.value = formater(lu);
}
</script>

<template>
  <input v-model="texte" class="montant" inputmode="decimal" :readonly="lectureSeule" :aria-invalid="invalide" @change="valider" @focus="($event.target as HTMLInputElement).select()" />
</template>
