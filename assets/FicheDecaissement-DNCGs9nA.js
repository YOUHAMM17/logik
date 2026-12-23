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
const { fiche, listes } = utiliserFiche(() => appeler('decaissements.obtenir', { no }), () => Promise.resolve());
async function annuler(): Promise<void> {
  if (await demander('Annuler ce paiement ? Les factures redeviendront à payer.', 'Annuler le paiement', 'Conserver') !== 'Annuler le paiement') return;
  await agirPuisFermer(router, () => appeler('decaissements.annuler', { no }));
}
<\/script>

<template>
  <Fenetre titre="Décaissements" icone="payer">
    <template v-if="fiche && listes">
      <div class="formulaire">
        <span># Pmt :</span><b>{{ fiche.noPaiement }}</b><span>Date paiement :</span><b>{{ fiche.date }}</b>
        <span>Fournisseur :</span><b>{{ fiche.fournisseur }} - {{ listes.fournisseurs.find((f) => f.code === fiche!.fournisseur)?.nom }}</b><span>Montant :</span><b>{{ formater(fiche.montant) }}</b>
        <span>Type :</span><b>{{ fiche.type === 'CH' ? 'Chèque' : 'Transfert électronique' }}</b><span>Statut :</span><b>{{ fiche.annule ? 'Annulé' : 'Émis' }}</b>
      </div>
      <table class="lignes"><thead><tr><th>No transaction de la facture</th><th class="montant">Montant payé</th></tr></thead><tbody><tr v-for="f in fiche.factures" :key="f.no"><td>{{ f.no }}</td><td class="montant">{{ formater(f.montant) }}</td></tr></tbody></table>
    </template>
    <template #actions><button v-if="fiche && !fiche.annule" class="bouton" @click="annuler"><Icone nom="retablir" :taille="16" />Annuler le paiement</button></template>
  </Fenetre>
</template>
`;export{e as default};