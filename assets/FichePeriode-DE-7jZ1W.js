var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import { appeler } from '../api.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import { libellePeriode } from '../../../moteur/dates.ts';

const props = defineProps<{ cle?: string }>();
const [annee, mois] = (props.cle ?? '').split('-').map(Number) as [number, number];
let depart = true;
const { fiche, modifie, enregistrer } = utiliserFiche(
  (l) => { depart = l.periodes.find((p) => p.annee === annee && p.mois === mois)?.ouverte ?? true; return { ouverte: depart }; },
  (f) => (f.ouverte === depart ? Promise.resolve() : appeler('periodes.definir', { annee, mois, ouverte: f.ouverte })),
);
<\/script>

<template>
  <Fenetre titre="Périodes du GL" icone="grandLivre" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche && cle" class="formulaire une">
      <span>Période :</span><b>{{ libellePeriode(cle) }}</b>
      <label for="ouverte">Ouverte :</label><input id="ouverte" v-model="fiche.ouverte" type="checkbox" />
    </div>
  </Fenetre>
</template>
`;export{e as default};