<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import Icone from './Icone.vue';

defineOptions({ inheritAttrs: false });
/** Code avec liste de valeurs : on tape le code, ou on le choisit dans la liste. */
const modele = defineModel<string>({ required: true });
const { options, titre } = defineProps<{ options: { code: string; nom: string }[]; titre: string; id?: string; lectureSeule?: boolean; requis?: boolean; sansNom?: boolean }>();
const emit = defineEmits<{ choisi: [code: string] }>();

const dialogue = ref<HTMLDialogElement>();
const ouvert = ref(false);
const cherche = ref('');
const nom = computed(() => options.find((o) => o.code === modele.value)?.nom ?? '');
const visibles = computed(() => {
  const n = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return options.filter((o) => n(`${o.code} ${o.nom}`).includes(n(cherche.value)));
});

async function ouvrir(): Promise<void> {
  cherche.value = '';
  ouvert.value = true;
  await nextTick();
  dialogue.value?.showModal();
}
function choisir(code: string): void {
  modele.value = code;
  ouvert.value = false;
  emit('choisi', code);
}
function saisir(): void {
  modele.value = modele.value.trim().toUpperCase();
  emit('choisi', modele.value);
}
</script>

<template>
  <span class="champ-code">
    <input v-bind="$attrs" :id="id" v-model="modele" :class="{ requis }" :readonly="lectureSeule" autocomplete="off" @change="saisir" />
    <button v-if="!lectureSeule" type="button" class="icone" :title="`Liste : ${titre}`" @click="ouvrir"><Icone nom="liste" /></button>
    <small v-if="nom && !sansNom">{{ nom }}</small>
    <dialog v-if="ouvert" ref="dialogue" class="liste-valeurs" :aria-label="titre" @close="ouvert = false">
      <header>{{ titre }}<button type="button" class="icone" title="Fermer la liste" @click="ouvert = false"><Icone nom="fermer" /></button></header>
      <input v-model="cherche" type="search" placeholder="Code ou nom" aria-label="Rechercher dans la liste" autofocus />
      <ul>
        <li v-for="o in visibles" :key="o.code"><button type="button" @click="choisir(o.code)"><b>{{ o.code }}</b> {{ o.nom }}</button></li>
        <li v-if="visibles.length === 0" class="vide">Aucun résultat</li>
      </ul>
    </dialog>
  </span>
</template>
