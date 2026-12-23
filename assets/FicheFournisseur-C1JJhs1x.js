var e=`<script setup lang="ts">
import { useRouter } from 'vue-router';
import Fenetre from '../composants/Fenetre.vue';
import ChampCode from '../composants/ChampCode.vue';
import { appeler } from '../api.ts';
import { informer } from '../boites.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import { LIBELLES_TAXES } from '../../../moteur/montants.ts';
import type { Fournisseur } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const router = useRouter();
const BOUTONS = ['Contact', 'Infos supplémentaires', 'Comptes achat', 'Mode de paiement', 'Factures info.', 'Fichiers joints', 'Avertissements'];
const { fiche, listes, modifie, enregistrer } = utiliserFiche<Fournisseur>(
  () => (props.cle ? appeler('fournisseurs.obtenir', { code: props.cle }) : {
    code: '', nom: '', type: 'GENERAL', langue: 'Français', contact: '', telephone: '', adresse: '', ville: '', province: 'QUÉBEC', codePostal: '', courriel: '',
    terme: 'NET30', taxes: 'PARTIELLE', compteAchat: '', modePaiement: 'CH', noTps: '', noTvq: '', neq: '', actif: true,
  }),
  (fournisseur) => appeler('fournisseurs.enregistrer', { fournisseur, creation: !props.cle }),
);
const ages = () => router.push({ path: '/visualiseur/agePayer', query: { de: '2000-01', a: '2000-01' } });
<\/script>

<template>
  <Fenetre titre="Fournisseurs" icone="payer" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche && listes" class="avec-cote">
      <div>
        <div class="formulaire">
          <label for="code"># Fourn. :</label><input id="code" v-model="fiche.code" class="requis court" maxlength="10" :readonly="!!cle" />
          <label for="actif">Actif :</label><input id="actif" v-model="fiche.actif" type="checkbox" />
          <label for="nom">Nom :</label><input id="nom" v-model="fiche.nom" class="requis" maxlength="60" />
          <label for="type">Type de fournisseur :</label><select id="type" v-model="fiche.type" class="requis"><option v-for="t in ['GENERAL', 'ENTRETIEN', 'SERVICES PUBLICS', 'PROFESSIONNEL']" :key="t">{{ t }}</option></select>
          <label for="contact">Contact :</label><input id="contact" v-model="fiche.contact" />
          <label for="langue">Langue :</label><select id="langue" v-model="fiche.langue" class="requis"><option>Français</option><option>Anglais</option></select>
        </div>
        <div class="deux">
          <fieldset><legend>Adresse</legend><div class="formulaire une">
            <label for="adresse">Adresse :</label><input id="adresse" v-model="fiche.adresse" />
            <label for="ville">Ville :</label><input id="ville" v-model="fiche.ville" />
            <label for="province">Province :</label><select id="province" v-model="fiche.province" class="requis"><option>QUÉBEC</option><option>ONTARIO</option><option>NOUVEAU-BRUNSWICK</option></select>
            <label for="cp">Code postal :</label><input id="cp" v-model="fiche.codePostal" class="court" />
            <label for="tel">Téléphone :</label><input id="tel" v-model="fiche.telephone" />
            <label for="courriel">Courriel :</label><input id="courriel" v-model="fiche.courriel" />
          </div></fieldset>
          <fieldset><legend>Financier</legend><div class="formulaire une">
            <label for="terme">Terme de paiement :</label><select id="terme" v-model="fiche.terme" class="requis"><option v-for="t in listes.termes.filter((x) => x.actif || x.code === fiche!.terme)" :key="t.code" :value="t.code">{{ t.description }}</option></select>
            <label for="taxes">Groupe de taxes :</label><select id="taxes" v-model="fiche.taxes" class="requis"><option v-for="(l, k) in LIBELLES_TAXES" :key="k" :value="k">{{ l }}</option></select>
            <label for="achat">Compte achat :</label><ChampCode id="achat" v-model="fiche.compteAchat" titre="Comptes du GL" :options="listes.comptes.filter((c) => c.categorie === 'Dépense')" />
            <label for="mode">Mode de paiement :</label><select id="mode" v-model="fiche.modePaiement"><option value="CH">Chèque</option><option value="TEF">Transfert électronique</option></select>
          </div></fieldset>
        </div>
        <fieldset><legend>Numéros</legend><div class="formulaire">
          <label for="tps">TPS :</label><input id="tps" v-model="fiche.noTps" placeholder="123456789 RT 0001" />
          <label for="tvq">TVQ :</label><input id="tvq" v-model="fiche.noTvq" placeholder="1234567890 TQ 0001" />
          <label for="neq">NEQ :</label><input id="neq" v-model="fiche.neq" />
        </div></fieldset>
      </div>
      <aside><button v-for="b in BOUTONS" :key="b" type="button" class="bouton hors" @click="informer(\`« \${b} » n'est pas programmé dans le prototype.\`)">{{ b }}</button><button type="button" class="bouton" @click="ages">Âge des comptes</button></aside>
    </div>
  </Fenetre>
</template>
`;export{e as default};