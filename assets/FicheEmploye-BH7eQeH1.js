var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { contexte } from '../session.ts';
import { utiliserFiche } from './utiliserFiche.ts';

const props = defineProps<{ cle?: string }>();
const { fiche, modifie, enregistrer } = utiliserFiche(
  () => (props.cle ? appeler('employes.obtenir', { code: props.cle }) : { code: '', nom: '', poste: '', taux: 0, heures: 7_000, embauche: contexte.value!.aujourdhui, actif: true }),
  (employe) => appeler('employes.enregistrer', { employe, creation: !props.cle }),
);
<\/script>

<template>
  <Fenetre titre="Employés" icone="paie" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche" class="formulaire une">
      <label for="code">No employé :</label><input id="code" v-model="fiche.code" class="requis court" maxlength="10" :readonly="!!cle" />
      <label for="nom">Nom :</label><input id="nom" v-model="fiche.nom" class="requis" maxlength="60" />
      <label for="poste">Poste :</label><input id="poste" v-model="fiche.poste" maxlength="60" />
      <label for="taux">Taux horaire ($) :</label><ChampMontant id="taux" v-model="fiche.taux" class="requis court" />
      <label for="heures">Heures habituelles :</label><ChampMontant id="heures" v-model="fiche.heures" class="court" />
      <label for="embauche">Date d'embauche :</label><input id="embauche" v-model="fiche.embauche" type="date" class="court" />
      <label for="actif">Actif :</label><input id="actif" v-model="fiche.actif" type="checkbox" />
    </div>
  </Fenetre>
</template>
`;export{e as default};