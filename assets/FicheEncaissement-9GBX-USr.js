var e=`<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import Icone from '../composants/Icone.vue';
import ChampCode from '../composants/ChampCode.vue';
import ChampMontant from '../composants/ChampMontant.vue';
import { appeler } from '../api.ts';
import { avertir, demander } from '../boites.ts';
import { contexte } from '../session.ts';
import { agirPuisFermer, utiliserFiche } from './utiliserFiche.ts';
import { formater } from '../../../moteur/montants.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const annule = ref(false);
interface Application { no: number; date: string; solde: number; montant: number }
const { fiche, listes, modifie, enregistrer } = utiliserFiche(
  async () => {
    if (!props.cle) return { date: contexte.value!.aujourdhui, client: '', montant: 0, factures: [] as Application[] };
    const e = await appeler('encaissements.obtenir', { lot: Number(props.cle) });
    annule.value = e.annule;
    return { date: e.date, client: e.client, montant: e.montant, factures: e.factures.map((f) => ({ ...f, date: '', solde: 0 })) as Application[] };
  },
  (f) => appeler('encaissements.enregistrer', { date: f.date, client: f.client, montant: f.montant, factures: f.factures.map(({ no, montant }) => ({ no, montant })) }),
);
const lecture = !!props.cle;
const applique = computed(() => fiche.value?.factures.reduce((s, f) => s + f.montant, 0) ?? 0);

async function clientChoisi(client: string): Promise<void> {
  try { fiche.value!.factures = (await appeler('facturesCar.ouvertes', { client })).map((f) => ({ no: f.no, date: f.dateDue, solde: f.solde, montant: 0 })); } catch (e) { await avertir(e); }
}
/** Applique le montant reçu aux factures les plus anciennes d'abord. */
function distribuer(): void {
  let reste = fiche.value!.montant;
  for (const f of fiche.value!.factures) { f.montant = Math.min(reste, f.solde); reste -= f.montant; }
}
async function annuler(): Promise<void> {
  if (await demander('Annuler cet encaissement ? Les factures seront rouvertes.', "Annuler l'encaissement", 'Conserver') !== "Annuler l'encaissement") return;
  await agirPuisFermer(router, () => appeler('encaissements.annuler', { lot: Number(props.cle) }));
}
<\/script>

<template>
  <Fenetre titre="Encaissements" icone="recevoir" :modifie="modifie" v-bind="lecture ? {} : { enregistrer }">
    <template v-if="fiche && listes">
      <p class="statut">Lot : <b>{{ cle ?? 'Nouveau' }}</b><template v-if="annule"> · <b>Annulé</b></template></p>
      <div class="formulaire">
        <label for="client">No client :</label><ChampCode id="client" v-model="fiche.client" requis titre="Clients" :options="listes.clients" :lecture-seule="lecture" @choisi="clientChoisi" />
        <label for="date">Date :</label><input id="date" v-model="fiche.date" type="date" class="requis" :readonly="lecture" />
        <label for="montant">Montant reçu :</label><ChampMontant id="montant" v-model="fiche.montant" class="requis" :lecture-seule="lecture" />
        <span>Non distribué :</span><b :class="{ erreur: fiche.montant !== applique }">{{ formater(fiche.montant - applique) }}</b>
      </div>
      <table class="lignes"><thead><tr><th>No facture</th><th v-if="!lecture">Date due</th><th v-if="!lecture" class="montant">Solde</th><th class="montant">Montant appliqué</th></tr></thead>
        <tbody><tr v-for="f in fiche.factures" :key="f.no"><td>{{ f.no }}</td><td v-if="!lecture">{{ f.date }}</td><td v-if="!lecture" class="montant">{{ formater(f.solde) }}</td><td><ChampMontant v-model="f.montant" :lecture-seule="lecture" :aria-label="\`Montant appliqué à \${f.no}\`" /></td></tr></tbody></table>
      <p v-if="fiche.factures.length === 0" class="vide">{{ fiche.client ? 'Aucune facture ouverte pour ce client.' : 'Choisissez un client pour voir ses factures ouvertes.' }}</p>
    </template>
    <template #actions>
      <button v-if="!lecture && fiche?.factures.length" class="bouton" @click="distribuer"><Icone nom="crochet" :taille="16" />Distribuer</button>
      <button v-if="lecture && !annule" class="bouton" @click="annuler"><Icone nom="retablir" :taille="16" />Annuler l'encaissement</button>
    </template>
  </Fenetre>
</template>
`;export{e as default};