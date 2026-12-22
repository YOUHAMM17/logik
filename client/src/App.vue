<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import BoiteMessage from './composants/BoiteMessage.vue';
import { jeton, surRupture } from './api.ts';
import { chargerContexte, contexte } from './session.ts';
import { boite } from './boites.ts';

const router = useRouter();
const affichee = ref(false);

surRupture((rupture) => {
  if (affichee.value) return;
  affichee.value = true;
  if (rupture === 'compagnie') {
    boite.value = {
      genre: 'avertissement', message: "La compagnie active a changé dans une autre fenêtre. Rien n'a été enregistré.", code: 9402, boutons: ['Fermer'],
      fermer: async () => {
        boite.value = null;
        affichee.value = false;
        if (window.opener) { window.close(); return; }
        await chargerContexte();
        await router.push('/');
      },
    };
    return;
  }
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
