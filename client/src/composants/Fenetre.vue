<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import Icone from './Icone.vue';
import type { NomIcone } from '../icones.ts';
import { contexte } from '../session.ts';
import { fermerFenetre } from '../fenetres.ts';
import { demander } from '../boites.ts';

/** Cadre commun des fiches : bandeau de titre, contenu, pied avec la compagnie et les actions. */
const props = defineProps<{
  titre: string;
  icone: NomIcone;
  enregistrer?: () => Promise<boolean>;
  modifie?: boolean;
  libelleEnregistrer?: string;
}>();
const router = useRouter();

onMounted(() => { document.title = `${props.titre} | Logik`; });

async function fermer(): Promise<void> {
  if (props.enregistrer && props.modifie) {
    const choix = await demander('Voulez-vous enregistrer les modifications ?', 'Oui', 'Non', 'Annuler');
    if (choix === 'Annuler') return;
    if (choix === 'Oui' && !(await props.enregistrer())) return;
    if (choix === 'Oui') return;
  }
  fermerFenetre(router);
}
</script>

<template>
  <div class="fenetre">
    <header class="fenetre-titre">
      <Icone :nom="icone" :taille="26" /><h1>{{ titre }}</h1>
      <button class="icone" title="Fermer la fenêtre" @click="fermer"><Icone nom="fermer" :taille="26" /></button>
    </header>
    <main class="fenetre-contenu"><slot /></main>
    <footer class="fenetre-pied">
      <strong>{{ contexte?.compagnie.nom }}</strong>
      <span class="actions">
        <slot name="actions" />
        <button v-if="enregistrer" class="bouton" @click="enregistrer()"><Icone nom="enregistrer" :taille="16" />{{ libelleEnregistrer ?? 'Enregistrer' }}</button>
        <button class="bouton" @click="fermer"><Icone nom="fermer" :taille="16" />Fermer</button>
      </span>
    </footer>
  </div>
</template>
