var e=`<script setup lang="ts">
import { ref } from 'vue';
import Fenetre from '../composants/Fenetre.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { utiliserFiche } from './utiliserFiche.ts';

const props = defineProps<{ cle?: string }>();
const nom = ref('');
const { fiche, modifie, enregistrer } = utiliserFiche(
  async (l) => {
    nom.value = l.comptes.find((c) => c.code === props.cle)?.nom ?? '';
    const g = await appeler('grille.lire', { grille: 'budgets' });
    return { montant: Number(g.lignes.find((x) => x.cle === props.cle)?.valeurs.budget ?? 0) };
  },
  (f) => appeler('budgets.enregistrer', { compte: props.cle!, montant: f.montant }),
);
<\/script>

<template>
  <Fenetre titre="Budgets du GL" icone="grandLivre" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche" class="formulaire une">
      <span>Compte GL :</span><b>{{ cle }} - {{ nom }}</b>
      <label for="budget">Budget annuel ($) :</label><ChampMontant id="budget" v-model="fiche.montant" class="court" />
    </div>
  </Fenetre>
</template>
`;export{e as default};