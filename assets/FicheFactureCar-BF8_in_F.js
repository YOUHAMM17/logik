var e=`<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import Icone from '../composants/Icone.vue';
import ChampCode from '../composants/ChampCode.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { demander } from '../boites.ts';
import { contexte } from '../session.ts';
import { agirPuisFermer, utiliserFiche } from './utiliserFiche.ts';
import { ajouterJours } from '../../../moteur/dates.ts';
import { calculerFacture, formater } from '../../../moteur/montants.ts';
import type { SaisieFactureCar } from '../../../moteur/car.ts';
import type { FactureCar } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const existante = ref<FactureCar | null>(null);
const vide = () => ({ compte: '', commentaire: '', taxable: true, quantite: 1, prix: 0 });
const { fiche, listes, modifie, enregistrer } = utiliserFiche<Required<SaisieFactureCar>>(
  async () => {
    if (props.cle) {
      const f = existante.value = await appeler('facturesCar.obtenir', { no: Number(props.cle) });
      return { client: f.client, date: f.date, dateDue: f.dateDue, terme: f.terme, taxes: f.taxes, remarque: f.remarque, lignes: f.lignes };
    }
    const date = contexte.value!.aujourdhui;
    return { client: '', date, dateDue: ajouterJours(date, 30), terme: '', taxes: 'AUCUNE', remarque: '', lignes: [vide()] };
  },
  (f) => appeler('facturesCar.enregistrer', f),
);
const lecture = !!props.cle;
const montant = (l: { quantite: number; prix: number }) => Math.round((Number(l.quantite) || 0) * l.prix);
const calcul = computed(() => existante.value ?? calculerFacture((fiche.value?.lignes ?? []).map((l) => ({ taxable: l.taxable, montant: montant(l) })), fiche.value?.taxes ?? 'AUCUNE'));

function clientChoisi(code: string): void {
  const c = listes.value?.clients.find((x) => x.code === code);
  if (!c || !fiche.value) return;
  fiche.value.taxes = c.taxes;
  fiche.value.terme = c.terme;
  majEcheance();
  if (fiche.value.lignes.length === 1 && !fiche.value.lignes[0]!.compte) fiche.value.lignes[0]!.compte = c.compteVente;
}
function majEcheance(): void {
  if (fiche.value?.date) fiche.value.dateDue = ajouterJours(fiche.value.date, listes.value?.termes.find((t) => t.code === fiche.value!.terme)?.jours ?? 30);
}
async function annuler(): Promise<void> {
  if (await demander('Annuler cette facture ? Une écriture inverse sera inscrite.', 'Annuler la facture', 'Conserver') !== 'Annuler la facture') return;
  await agirPuisFermer(router, () => appeler('facturesCar.annuler', { no: Number(props.cle) }));
}
<\/script>

<template>
  <Fenetre titre="Facturation" icone="recevoir" :modifie="modifie" v-bind="lecture ? {} : { enregistrer }">
    <template v-if="fiche && listes">
      <p class="statut">Facture : <b>{{ existante ? \`#\${existante.no}\` : 'Nouvelle' }}</b><template v-if="existante"> · {{ existante.statut }} · Solde : <b>{{ formater(existante.solde) }}</b></template></p>
      <div class="formulaire">
        <label for="client">No client :</label><ChampCode id="client" v-model="fiche.client" requis titre="Clients" :options="listes.clients.filter((c) => c.actif)" :lecture-seule="lecture" @choisi="clientChoisi" />
        <label for="taxes">Groupe de taxes :</label><select id="taxes" v-model="fiche.taxes" class="requis" :disabled="lecture"><option value="AUCUNE">Sans taxe</option><option value="COMPLETE">TPS et TVQ</option></select>
        <label for="date">Date fact. :</label><input id="date" v-model="fiche.date" type="date" class="requis" :readonly="lecture" @change="majEcheance" />
        <label for="due">Date due :</label><input id="due" v-model="fiche.dateDue" type="date" class="requis" :readonly="lecture" />
        <label for="remarque">Remarque :</label><input id="remarque" v-model="fiche.remarque" :readonly="lecture" /><span>Période GL :</span><b>{{ fiche.date.slice(0, 7) }}</b>
      </div>
      <table class="lignes">
        <thead><tr><th>Code GL</th><th>Description</th><th>Taxable</th><th class="montant">Quantité</th><th class="montant">Prix unit.</th><th class="montant">Montant</th><th v-if="!lecture"><button type="button" class="icone" title="Ajouter une ligne" @click="fiche.lignes.push(vide())"><Icone nom="ajout" /></button></th></tr></thead>
        <tbody><tr v-for="(l, i) in fiche.lignes" :key="i">
          <td><ChampCode v-model="l.compte" titre="Comptes du GL" :options="listes.comptes.filter((c) => c.categorie === 'Revenu')" :lecture-seule="lecture" :aria-label="\`Compte ligne \${i + 1}\`" /></td>
          <td><input v-model="l.commentaire" :readonly="lecture" :aria-label="\`Description ligne \${i + 1}\`" /></td>
          <td class="centre"><input v-model="l.taxable" type="checkbox" :disabled="lecture" :aria-label="\`Taxable ligne \${i + 1}\`" /></td>
          <td><input v-model.number="l.quantite" type="number" min="0" step="any" class="montant" :readonly="lecture" :aria-label="\`Quantité ligne \${i + 1}\`" /></td>
          <td><ChampMontant v-model="l.prix" :lecture-seule="lecture" :aria-label="\`Prix ligne \${i + 1}\`" /></td><td class="montant">{{ formater(montant(l)) }}</td>
          <td v-if="!lecture"><button type="button" class="icone danger" title="Retirer la ligne" :disabled="fiche.lignes.length === 1" @click="fiche.lignes.splice(i, 1)"><Icone nom="corbeille" /></button></td>
        </tr></tbody>
      </table>
      <fieldset class="resume"><legend>Résumé</legend><dl><dt>Sous-total</dt><dd>{{ formater(calcul.sousTotal) }}</dd><dt>TPS</dt><dd>{{ formater(calcul.tps) }}</dd><dt>TVQ</dt><dd>{{ formater(calcul.tvq) }}</dd><dt>Total</dt><dd data-champ="total">{{ formater(calcul.total) }}</dd></dl></fieldset>
    </template>
    <template #actions><button v-if="existante?.statut === 'Ouverte'" class="bouton" @click="annuler"><Icone nom="retablir" :taille="16" />Annuler la facture</button></template>
  </Fenetre>
</template>
`;export{e as default};