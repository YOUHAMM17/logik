var e=`<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import Icone from '../composants/Icone.vue';
import ChampCode from '../composants/ChampCode.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { demander } from '../boites.ts';
import { contexte } from '../session.ts';
import { agirPuisFermer, utiliserFiche } from './utiliserFiche.ts';
import { formater } from '../../../moteur/montants.ts';
import type { LigneGL, TransactionGL } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const vide = (): LigneGL => ({ compte: '', description: '', debit: 0, credit: 0 });
type Saisie = Pick<TransactionGL, 'date' | 'description' | 'lignes'> & Partial<TransactionGL>;

const { fiche, listes, modifie, enregistrer } = utiliserFiche<Saisie>(
  () => (props.cle ? appeler('transactions.obtenir', { no: Number(props.cle) }) : { date: contexte.value!.aujourdhui, description: '', lignes: [vide(), vide()] }),
  ({ date, description, lignes }) => appeler('transactions.enregistrer', { date, description, lignes: lignes.map((l) => ({ ...l, description: l.description || description })) }),
);
const totaux = computed(() => ({ debit: fiche.value?.lignes.reduce((s, l) => s + l.debit, 0) ?? 0, credit: fiche.value?.lignes.reduce((s, l) => s + l.credit, 0) ?? 0 }));
const lecture = !!props.cle;

async function renverser(): Promise<void> {
  if (await demander('Inscrire une transaction inverse à la date du jour ?', 'Renverser', 'Annuler') !== 'Renverser') return;
  await agirPuisFermer(router, () => appeler('transactions.annuler', { no: Number(props.cle) }));
}
<\/script>

<template>
  <Fenetre titre="Transactions au GL" icone="grandLivre" :modifie="modifie" v-bind="lecture ? {} : { enregistrer }">
    <template v-if="fiche && listes">
      <div class="formulaire">
        <label for="date">Date :</label><input id="date" v-model="fiche.date" type="date" class="requis" :readonly="lecture" />
        <span>Période GL :</span><b>{{ fiche.date.slice(0, 7) }}</b>
        <label for="description">Description :</label><input id="description" v-model="fiche.description" class="requis" maxlength="80" :readonly="lecture" />
        <span># Trans. :</span><b>{{ fiche.no ?? 'Nouvelle' }}<template v-if="fiche.source"> ({{ fiche.source }})</template></b>
      </div>
      <table class="lignes">
        <thead><tr><th>#</th><th>Code GL</th><th>Description</th><th class="montant">Débit</th><th class="montant">Crédit</th><th v-if="!lecture" /></tr></thead>
        <tbody><tr v-for="(l, i) in fiche.lignes" :key="i">
          <td>{{ i + 1 }}</td>
          <td><ChampCode v-model="l.compte" titre="Comptes du GL" :options="listes.comptes" :lecture-seule="lecture" :aria-label="\`Compte ligne \${i + 1}\`" /></td>
          <td><input v-model="l.description" :readonly="lecture" :aria-label="\`Description ligne \${i + 1}\`" /></td>
          <td><ChampMontant v-model="l.debit" :lecture-seule="lecture" :aria-label="\`Débit ligne \${i + 1}\`" /></td>
          <td><ChampMontant v-model="l.credit" :lecture-seule="lecture" :aria-label="\`Crédit ligne \${i + 1}\`" /></td>
          <td v-if="!lecture"><button type="button" class="icone danger" title="Retirer la ligne" :disabled="fiche.lignes.length <= 2" @click="fiche.lignes.splice(i, 1)"><Icone nom="corbeille" /></button></td>
        </tr></tbody>
        <tfoot><tr><td /><td><button v-if="!lecture" type="button" class="bouton" @click="fiche.lignes.push(vide())"><Icone nom="ajout" :taille="16" />Ajouter une ligne</button></td>
          <td class="droite">Total :</td><td class="montant">{{ formater(totaux.debit) }}</td><td class="montant">{{ formater(totaux.credit) }}</td><td v-if="!lecture" /></tr>
          <tr :class="{ erreur: totaux.debit !== totaux.credit }"><td /><td /><td class="droite">Solde :</td><td class="montant" colspan="2">{{ formater(totaux.debit - totaux.credit) }}</td><td v-if="!lecture" /></tr></tfoot>
      </table>
    </template>
    <template #actions><button v-if="lecture && fiche?.source === 'JG'" class="bouton" @click="renverser"><Icone nom="retablir" :taille="16" />Renversement</button></template>
  </Fenetre>
</template>
`;export{e as default};