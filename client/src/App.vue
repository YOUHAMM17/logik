<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import BoiteMessage from './composants/BoiteMessage.vue';
import { jeton, surSessionExpiree } from './api.ts';
import { contexte } from './session.ts';
import { boite } from './boites.ts';

const router = useRouter();
const affichee = ref(false);

surSessionExpiree(() => {
  if (affichee.value) return;
  affichee.value = true;
  jeton.ecrire(null);
  boite.value = {
    genre: 'avertissement', message: 'Votre session est expirée.', code: 9401, boutons: ['Fermer'],
    fermer: () => {
      boite.value = null;
      affichee.value = false;
      contexte.value = null;
      if (window.opener) window.close();
      void router.push('/connexion');
    },
  };
});
</script>

<template>
  <RouterView />
  <BoiteMessage />
</template>
