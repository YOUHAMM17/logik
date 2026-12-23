var e=`<script setup lang="ts">
import { defineAsyncComponent, type Component } from 'vue';

defineProps<{ type: string; cle?: string }>();
const FICHES: Record<string, Component> = {
  compte: defineAsyncComponent(() => import('./FicheCompte.vue')),
  periode: defineAsyncComponent(() => import('./FichePeriode.vue')),
  budget: defineAsyncComponent(() => import('./FicheBudget.vue')),
  transaction: defineAsyncComponent(() => import('./FicheTransaction.vue')),
  fournisseur: defineAsyncComponent(() => import('./FicheFournisseur.vue')),
  factureCap: defineAsyncComponent(() => import('./FicheFactureCap.vue')),
  decaissement: defineAsyncComponent(() => import('./FicheDecaissement.vue')),
  client: defineAsyncComponent(() => import('./FicheClient.vue')),
  factureCar: defineAsyncComponent(() => import('./FicheFactureCar.vue')),
  encaissement: defineAsyncComponent(() => import('./FicheEncaissement.vue')),
  employe: defineAsyncComponent(() => import('./FicheEmploye.vue')),
  paie: defineAsyncComponent(() => import('./FichePaie.vue')),
  audit: defineAsyncComponent(() => import('./FicheAudit.vue')),
  utilisateur: defineAsyncComponent(() => import('./FicheUtilisateur.vue')),
};
<\/script>

<template>
  <component :is="FICHES[type]" v-if="FICHES[type]" :cle="cle || undefined" />
  <p v-else class="vide">Fiche inconnue.</p>
</template>
`;export{e as default};