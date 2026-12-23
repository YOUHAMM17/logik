var e=`<script setup lang="ts">
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { demander } from '../boites.ts';
import { agirPuisFermer, utiliserFiche } from './utiliserFiche.ts';
import { formater } from '../../../moteur/montants.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const no = Number(props.cle);
const { fiche } = utiliserFiche(() => appeler('paies.obtenir', { no }), () => Promise.resolve());
async function annuler(): Promise<void> {
  if (await demander('Annuler cette paie ? Une écriture inverse sera inscrite.', 'Annuler la paie', 'Conserver') !== 'Annuler la paie') return;
  await agirPuisFermer(router, () => appeler('paies.annuler', { no }));
}
<\/script>

<template>
  <Fenetre titre="Paies" icone="paie">
    <template v-if="fiche">
      <div class="formulaire">
        <span>No paie :</span><b>{{ fiche.no }}</b><span>Date :</span><b>{{ fiche.date }}</b>
        <span>Statut :</span><b>{{ fiche.annulee ? 'Annulée' : 'Inscrite' }}</b><span>Transaction au GL :</span><b>{{ fiche.transaction }}</b>
        <span>Net versé :</span><b>{{ formater(fiche.net) }}</b><span>Charges de l'employeur :</span><b>{{ formater(fiche.chargesEmployeur) }}</b>
      </div>
      <div class="defile"><table class="lignes">
        <thead><tr><th>Employé</th><th class="montant">Heures</th><th class="montant">Supplém.</th><th class="montant">Brut</th><th class="montant">Impôt</th><th class="montant">RRQ</th><th class="montant">RQAP</th><th class="montant">AE</th><th class="montant">Net</th></tr></thead>
        <tbody><tr v-for="l in fiche.lignes" :key="l.employe"><td>{{ l.employe }} - {{ l.nom }}</td><td v-for="k in (['heures', 'supplementaires', 'brut', 'impot', 'rrq', 'rqap', 'ae', 'net'] as const)" :key="k" class="montant">{{ formater(l[k]) }}</td></tr></tbody>
      </table></div>
      <p class="note">Taux de retenue fictifs.</p>
    </template>
    <template #actions><button v-if="fiche && !fiche.annulee" class="bouton" @click="annuler"><Icone nom="retablir" :taille="16" />Annuler la paie</button></template>
  </Fenetre>
</template>
`;export{e as default};