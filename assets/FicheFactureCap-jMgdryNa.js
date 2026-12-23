var e=`<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import Icone from '../composants/Icone.vue';
import ChampCode from '../composants/ChampCode.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { demander, informer } from '../boites.ts';
import { contexte } from '../session.ts';
import { brouillonIA } from '../ia/brouillon.ts';
import { agirPuisFermer, utiliserFiche } from './utiliserFiche.ts';
import { ajouterJours } from '../../../moteur/dates.ts';
import { calculerFacture, formater, LIBELLES_TAXES } from '../../../moteur/montants.ts';
import { estCompteAchat, SEUIL_APPROBATION, type SaisieFactureCap } from '../../../moteur/cap.ts';
import type { FactureCap, LigneFacture, TransactionGL } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const onglet = ref<'facturation' | 'gl' | 'fichiers'>('facturation');
const existante = ref<FactureCap | null>(null);
const ecriture = ref<TransactionGL | null>(null);
const vide = (): LigneFacture => ({ compte: '', commentaire: '', taxable: true, montant: 0 });
const provenance = ref(false);
const alertes = ref<string[]>([]);

const { fiche, listes, modifie, enregistrer: sauver } = utiliserFiche<Required<SaisieFactureCap>>(
  async (l) => {
    const date = contexte.value!.aujourdhui;
    const neuve = { fournisseur: '', noFacture: '', date, dateDue: ajouterJours(date, 30), terme: '', taxes: 'PARTIELLE' as const, commentaire: '', montantTotal: 0, lignes: [vide()] };
    if (!props.cle) {
      const recu = brouillonIA.prendre();
      if (!recu) return neuve;
      const b = recu.saisie;
      alertes.value = recu.alertes;
      provenance.value = true;
      const f = l.fournisseurs.find((x) => x.code === b.fournisseur);
      const jours = l.termes.find((t) => t.code === f?.terme)?.jours ?? 30;
      return { ...neuve, ...b, terme: f?.terme ?? '', taxes: f?.taxes ?? 'PARTIELLE', dateDue: b.dateDue ?? ajouterJours(b.date, jours) };
    }
    const r = await appeler('facturesCap.obtenir', { no: Number(props.cle) });
    existante.value = r.facture;
    ecriture.value = r.ecriture;
    const { fournisseur, noFacture, date: d, dateDue, terme, taxes, commentaire, total, lignes } = r.facture;
    return { fournisseur, noFacture, date: d, dateDue, terme, taxes, commentaire, montantTotal: total, lignes };
  },
  (f) => appeler('facturesCap.enregistrer', f),
);
const lecture = !!props.cle;
/** Un brouillon de l'IA signalé par les contrôles ne s'enregistre qu'après une confirmation explicite. */
async function enregistrer(): Promise<boolean> {
  if (alertes.value.length && await demander(\`Les contrôles avaient signalé : \${alertes.value.join(' ; ')}. Avez-vous vérifié ces points ?\`, 'Vérifié, enregistrer', 'Revenir') !== 'Vérifié, enregistrer') return false;
  return sauver();
}
const calcul = computed(() => calculerFacture(fiche.value?.lignes ?? [], fiche.value?.taxes ?? 'AUCUNE'));
const affiche = computed(() => existante.value ? { sousTotal: existante.value.sousTotal, tps: existante.value.tps, tvq: existante.value.tvq, total: existante.value.total } : calcul.value);
const ecart = computed(() => (fiche.value?.montantTotal ?? 0) - affiche.value.total);
const nomCompte = (code: string) => listes.value?.comptes.find((c) => c.code === code)?.nom ?? '';

/** Le fournisseur apporte ses valeurs par défaut : terme, taxes, échéance et compte d'achat. */
function fournisseurChoisi(code: string): void {
  const f = listes.value?.fournisseurs.find((x) => x.code === code);
  if (!f || !fiche.value) return;
  fiche.value.terme = f.terme;
  fiche.value.taxes = f.taxes;
  majEcheance();
  if (fiche.value.lignes.length === 1 && !fiche.value.lignes[0]!.compte) fiche.value.lignes[0]!.compte = f.compteAchat;
}
function majEcheance(): void {
  if (fiche.value?.date) fiche.value.dateDue = ajouterJours(fiche.value.date, listes.value?.termes.find((t) => t.code === fiche.value!.terme)?.jours ?? 30);
}
async function annuler(): Promise<void> {
  if (await demander('Annuler cette facture ? Une écriture inverse sera inscrite.', 'Annuler la facture', 'Conserver') !== 'Annuler la facture') return;
  await agirPuisFermer(router, () => appeler('facturesCap.annuler', { no: Number(props.cle) }));
}
<\/script>

<template>
  <Fenetre titre="Factures" icone="payer" :modifie="modifie || provenance" :libelle-enregistrer="contexte?.libelleRenomme ? 'Sauvegarder' : 'Enregistrer'" v-bind="lecture ? {} : { enregistrer }">
    <template v-if="fiche && listes">
      <p class="statut">Statut : <b>{{ existante?.statut ?? 'Nouvelle' }}</b><template v-if="existante"> · Solde : <b>{{ formater(existante.solde) }}</b> · Saisie par : <b>{{ existante.creePar }}</b><template v-if="existante.approbation"> · Approuvée par : <b>{{ existante.approbation.par }}</b></template></template></p>
      <p v-if="existante?.motifRefus" class="bandeau-ia">Facture refusée. Motif : {{ existante.motifRefus }}</p>
      <p v-if="provenance" class="bandeau-ia"><Icone nom="ia" />Brouillon préparé par la saisie assistée. Vérifiez avant d'enregistrer.</p>
      <ul v-if="alertes.length" class="alertes-ia"><li v-for="a in alertes" :key="a">{{ a }}</li></ul>
      <fieldset><legend>Contact</legend><div class="formulaire">
        <label for="fournisseur">Fournisseur :</label><ChampCode id="fournisseur" v-model="fiche.fournisseur" requis titre="Fournisseurs" :options="listes.fournisseurs.filter((f) => f.actif)" :lecture-seule="lecture" @choisi="fournisseurChoisi" />
        <label for="terme">Termes de paiement :</label><select id="terme" v-model="fiche.terme" class="requis" :disabled="lecture" @change="majEcheance"><option value="" /><option v-for="t in listes.termes" :key="t.code" :value="t.code">{{ t.description }}</option></select>
        <span /><span /><label for="taxes">Groupe de taxes :</label><select id="taxes" v-model="fiche.taxes" class="requis" :disabled="lecture"><option v-for="(l, k) in LIBELLES_TAXES" :key="k" :value="k">{{ l }}</option></select>
      </div></fieldset>
      <div class="onglets" role="tablist">
        <button type="button" role="tab" :aria-selected="onglet === 'facturation'" @click="onglet = 'facturation'">Facturation</button>
        <button type="button" role="tab" :aria-selected="onglet === 'gl'" @click="onglet = 'gl'">Transaction au GL</button>
        <button type="button" role="tab" :aria-selected="onglet === 'fichiers'" @click="informer('Les fichiers joints ne sont pas programmés dans le prototype.')">Fichiers joints</button>
      </div>
      <template v-if="onglet === 'facturation'">
        <fieldset><legend>Informations générales</legend><div class="formulaire">
          <label for="date">Date de facture :</label><input id="date" v-model="fiche.date" type="date" class="requis" :readonly="lecture" @change="majEcheance" />
          <label for="due">Date due :</label><input id="due" v-model="fiche.dateDue" type="date" :readonly="lecture" />
          <label for="no">No facture :</label><input id="no" v-model="fiche.noFacture" class="requis" maxlength="20" :readonly="lecture" />
          <span>Période GL :</span><b>{{ fiche.date.slice(0, 7) }}</b>
          <label for="total">Montant total :</label><ChampMontant id="total" v-model="fiche.montantTotal" class="requis" :lecture-seule="lecture" />
          <label for="commentaire">Commentaire :</label><input id="commentaire" v-model="fiche.commentaire" :readonly="lecture" />
        </div></fieldset>
        <table class="lignes">
          <thead><tr><th>Compte GL</th><th>Commentaire</th><th>Taxable</th><th class="montant">Montant ($)</th><th v-if="!lecture"><button type="button" class="icone" title="Ajouter une ligne" @click="fiche.lignes.push(vide())"><Icone nom="ajout" /></button></th></tr></thead>
          <tbody><tr v-for="(l, i) in fiche.lignes" :key="i">
            <td><ChampCode v-model="l.compte" titre="Comptes du GL" :options="listes.comptes.filter((c) => c.actif && estCompteAchat(c))" :lecture-seule="lecture" :aria-label="\`Compte ligne \${i + 1}\`" /></td>
            <td><input v-model="l.commentaire" :readonly="lecture" :aria-label="\`Commentaire ligne \${i + 1}\`" /></td>
            <td class="centre"><input v-model="l.taxable" type="checkbox" :disabled="lecture" :aria-label="\`Taxable ligne \${i + 1}\`" /></td>
            <td><ChampMontant v-model="l.montant" :lecture-seule="lecture" :aria-label="\`Montant ligne \${i + 1}\`" /></td>
            <td v-if="!lecture"><button type="button" class="icone danger" title="Retirer la ligne" :disabled="fiche.lignes.length === 1" @click="fiche.lignes.splice(i, 1)"><Icone nom="corbeille" /></button></td>
          </tr></tbody>
        </table>
        <fieldset class="resume"><legend>Résumé</legend>
          <dl><dt>Sous-total</dt><dd data-champ="sousTotal">{{ formater(affiche.sousTotal) }}</dd><dt>TPS</dt><dd data-champ="tps">{{ formater(affiche.tps) }}</dd><dt>TVQ</dt><dd data-champ="tvq">{{ formater(affiche.tvq) }}</dd><dt>Total</dt><dd data-champ="total">{{ formater(affiche.total) }}</dd></dl>
          <p v-if="!lecture && ecart !== 0" class="erreur">Écart avec le montant total : {{ formater(ecart) }}</p>
          <p v-if="!lecture && Math.abs(affiche.total) >= SEUIL_APPROBATION">Une autre personne devra approuver cette facture avant son paiement.</p>
        </fieldset>
      </template>
      <template v-else>
        <table v-if="ecriture" class="lignes"><thead><tr><th>Code GL</th><th>Nom</th><th>Description</th><th class="montant">Débit</th><th class="montant">Crédit</th></tr></thead>
          <tbody><tr v-for="(l, i) in ecriture.lignes" :key="i"><td>{{ l.compte }}</td><td>{{ nomCompte(l.compte) }}</td><td>{{ l.description }}</td><td class="montant">{{ l.debit ? formater(l.debit) : '' }}</td><td class="montant">{{ l.credit ? formater(l.credit) : '' }}</td></tr></tbody></table>
        <p v-else class="vide">L'écriture sera visible après l'enregistrement.</p>
      </template>
    </template>
    <template #actions><button v-if="existante && existante.statut !== 'Annulée' && existante.solde === existante.total" class="bouton" @click="annuler"><Icone nom="retablir" :taille="16" />Annuler la facture</button></template>
  </Fenetre>
</template>
`;export{e as default};