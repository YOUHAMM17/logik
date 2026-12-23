var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import { appeler } from '../api.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import type { Categorie, Compte } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const CATEGORIES: Categorie[] = ['Banque', 'Actif', 'Passif', 'Avoir', 'Revenu', 'Dépense'];
const { fiche, listes, modifie, enregistrer } = utiliserFiche<Compte>(
  (l) => (props.cle ? appeler('comptes.obtenir', { code: props.cle }) : { code: '', nom: '', categorie: 'Dépense', groupe: l.groupes.at(-1)!, actif: true }),
  (compte) => appeler('comptes.enregistrer', { compte, creation: !props.cle }),
);
<\/script>

<template>
  <Fenetre titre="Comptes du GL" icone="grandLivre" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche && listes" class="formulaire une">
      <label for="code">Code GL :</label><input id="code" v-model="fiche.code" class="requis court" maxlength="6" :readonly="!!cle" />
      <label for="nom">Nom français :</label><input id="nom" v-model="fiche.nom" class="requis" maxlength="60" />
      <label for="categorie">Catégorie du GL :</label><select id="categorie" v-model="fiche.categorie" :disabled="!!cle"><option v-for="c in CATEGORIES" :key="c">{{ c }}</option></select>
      <label for="groupe">Groupe de comptes :</label><select id="groupe" v-model="fiche.groupe"><option v-for="g in listes.groupes" :key="g">{{ g }}</option></select>
      <label for="actif">Actif :</label><input id="actif" v-model="fiche.actif" type="checkbox" />
    </div>
  </Fenetre>
</template>
`;export{e as default};