<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { boite } from '../boites.ts';
import Icone from './Icone.vue';

const dialogue = ref<HTMLDialogElement>();
const TITRES = { avertissement: 'AVERTISSEMENT', question: 'CONFIRMATION', information: 'INFORMATION' };

watch(boite, async (b) => {
  await nextTick();
  if (b) dialogue.value?.showModal();
});
</script>

<template>
  <dialog v-if="boite" ref="dialogue" class="boite" :class="boite.genre" role="alertdialog" aria-labelledby="boite-titre" @cancel.prevent="boite.fermer(boite.boutons.at(-1)!)">
    <header id="boite-titre"><Icone :nom="boite.genre === 'question' ? 'question' : boite.genre === 'information' ? 'crochet' : 'alerte'" /> {{ TITRES[boite.genre] }}</header>
    <p class="message">{{ boite.message }}<template v-if="boite.code"> ({{ boite.code }})</template></p>
    <footer>
      <button v-for="(b, i) in boite.boutons" :key="b" class="bouton" :autofocus="i === 0" @click="boite.fermer(b)">{{ b }}</button>
    </footer>
  </dialog>
</template>
