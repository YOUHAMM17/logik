var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import ChampCode from '../composants/ChampCode.vue';
import { appeler } from '../api.ts';
import { informer } from '../boites.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import { LIBELLES_TAXES } from '../../../moteur/montants.ts';
import type { Client } from '../../../moteur/types.ts';

const props = defineProps<{ cle?: string }>();
const BOUTONS = ['Expédié à', 'Contacts', 'Infos supplémentaires', 'Soum./Comm./Fact.', 'Encaissements'];
const { fiche, listes, modifie, enregistrer } = utiliserFiche<Client>(
  () => (props.cle ? appeler('clients.obtenir', { code: props.cle }) : {
    code: '', nom: '', adresse: '', ville: '', province: 'QUÉBEC', codePostal: '', langue: 'Français', telephone: '', courriel: '', contact: '', territoire: 'QUEBEC',
    compteVente: '', taxes: 'AUCUNE', terme: 'NET30', actif: true, creeLe: '',
  }),
  (client) => appeler('clients.enregistrer', { client, creation: !props.cle }),
);
<\/script>

<template>
  <Fenetre titre="Clients" icone="recevoir" :enregistrer="enregistrer" :modifie="modifie">
    <div v-if="fiche && listes" class="avec-cote">
      <div class="deux">
        <div class="formulaire une">
          <label for="code">No client :</label><input id="code" v-model="fiche.code" class="requis court" maxlength="10" :readonly="!!cle" />
          <label for="nom">Nom :</label><input id="nom" v-model="fiche.nom" class="requis" maxlength="60" />
          <label for="adresse">Adresse :</label><input id="adresse" v-model="fiche.adresse" />
          <label for="ville">Ville :</label><input id="ville" v-model="fiche.ville" />
          <label for="province">Province :</label><select id="province" v-model="fiche.province" class="requis"><option>QUÉBEC</option><option>ONTARIO</option><option>NOUVEAU-BRUNSWICK</option></select>
          <label for="cp">Code postal :</label><input id="cp" v-model="fiche.codePostal" class="court" />
          <label for="langue">Langue :</label><select id="langue" v-model="fiche.langue" class="requis"><option>Français</option><option>Anglais</option></select>
          <label for="tel">Tél 1 Numéro :</label><input id="tel" v-model="fiche.telephone" />
          <label for="contact">Contact :</label><input id="contact" v-model="fiche.contact" />
          <label for="courriel">Courriel :</label><input id="courriel" v-model="fiche.courriel" />
        </div>
        <div class="formulaire une">
          <label for="vente">Compte vente :</label><ChampCode id="vente" v-model="fiche.compteVente" titre="Comptes du GL" :options="listes.comptes.filter((c) => c.categorie === 'Revenu')" />
          <label for="taxes">Groupe de taxes :</label><select id="taxes" v-model="fiche.taxes" class="requis"><option value="AUCUNE">{{ LIBELLES_TAXES.AUCUNE }}</option><option value="COMPLETE">TPS et TVQ</option></select>
          <label for="terme">Terme de paiement :</label><select id="terme" v-model="fiche.terme" class="requis"><option v-for="t in listes.termes.filter((x) => x.actif || x.code === fiche!.terme)" :key="t.code" :value="t.code">{{ t.description }}</option></select>
          <label for="actif">Actif :</label><input id="actif" v-model="fiche.actif" type="checkbox" />
          <span>Date de création :</span><span>{{ fiche.creeLe || '-' }}</span>
        </div>
      </div>
      <aside><button v-for="b in BOUTONS" :key="b" type="button" class="bouton hors" @click="informer(\`« \${b} » n'est pas programmé dans le prototype.\`)">{{ b }}</button></aside>
    </div>
  </Fenetre>
</template>
`;export{e as default};