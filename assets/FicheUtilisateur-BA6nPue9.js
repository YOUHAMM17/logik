var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import { appeler } from '../api.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import { elementsDe, MODULES } from '../../../moteur/menus.ts';

const props = defineProps<{ cle?: string }>();
const modules = MODULES.filter((m) => m.colonnes.length && m.cle !== 'ia').map((m) => ({ libelle: m.libelle, ecrans: elementsDe(m).filter((e) => e.ecran) }));
const { fiche, modifie, enregistrer } = utiliserFiche(
  () => appeler('utilisateurs.obtenir', { code: props.cle! }),
  (u) => appeler('utilisateurs.enregistrer', { code: u.code, actif: u.actif, restrictions: u.restrictions }),
);
<\/script>

<template>
  <Fenetre titre="Utilisateurs" icone="systeme" :enregistrer="enregistrer" :modifie="modifie">
    <template v-if="fiche">
      <div class="formulaire"><span>Code utilisateur :</span><b>{{ fiche.code }}</b><span>Nom :</span><b>{{ fiche.nom }}</b><label for="actif">Actif :</label><input id="actif" v-model="fiche.actif" type="checkbox" /></div>
      <h2>Écrans refusés</h2>
      <div class="deux"><fieldset v-for="m in modules" :key="m.libelle"><legend>{{ m.libelle }}</legend>
        <label v-for="e in m.ecrans" :key="e.pgm" class="case"><input v-model="fiche.restrictions" type="checkbox" :value="e.pgm" /> {{ e.libelle }} <small>{{ e.pgm }}</small></label></fieldset></div>
    </template>
  </Fenetre>
</template>
`;export{e as default};