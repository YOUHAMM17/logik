var e=`<script setup lang="ts">
import Fenetre from '../composants/Fenetre.vue';
import { appeler } from '../api.ts';
import { utiliserFiche } from './utiliserFiche.ts';
import { LIBELLES_CHAMP } from '../../../moteur/audit.ts';
import { horodater } from '../../../moteur/grilles.ts';
import { trouverEcran } from '../../../moteur/menus.ts';

const props = defineProps<{ cle?: string }>();
const { fiche } = utiliserFiche(() => appeler('audit.obtenir', { no: Number(props.cle) }), () => Promise.resolve());
<\/script>

<template>
  <Fenetre titre="Piste d'audit" icone="systeme">
    <template v-if="fiche">
      <div class="formulaire">
        <span>Entrée :</span><b>{{ fiche.no }}</b><span>Date et heure :</span><b>{{ horodater(fiche.quand) }}</b>
        <span>Utilisateur :</span><b>{{ fiche.utilisateur }}</b><span>Écran :</span><b>{{ trouverEcran(fiche.pgm)?.element.libelle }} ({{ fiche.pgm }})</b>
      </div>
      <template v-for="c in fiche.changements" :key="\`\${c.objet}\${c.cle}\`">
        <h2 class="objet-audit">{{ c.objet }} {{ c.cle }} <span class="etiquette-cat">{{ c.genre }}</span></h2>
        <table class="lignes audit"><thead><tr><th>Champ</th><th>Avant</th><th>Après</th></tr></thead>
          <tbody><tr v-for="x in c.champs" :key="x.champ"><td>{{ LIBELLES_CHAMP[x.champ] ?? x.champ }}</td><td>{{ x.avant ?? '—' }}</td><td><b>{{ x.apres ?? '—' }}</b></td></tr></tbody></table>
      </template>
    </template>
  </Fenetre>
</template>
`;export{e as default};