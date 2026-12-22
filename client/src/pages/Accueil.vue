<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { MODULES } from '../../../moteur/menus.ts';
import { contexte } from '../session.ts';
import { informer } from '../boites.ts';
import type { NomIcone } from '../icones.ts';

const router = useRouter();
onMounted(() => { document.title = `Accueil - ${contexte.value?.environnement === 'test' ? 'Test' : 'Acceptation'} - ${contexte.value?.version} | Logik`; });

async function ouvrir(cle: string, hors: boolean, libelle: string): Promise<void> {
  if (hors) await informer(`Le module « ${libelle} » ne fait pas partie du prototype.`);
  else await router.push(`/menu/${cle}`);
}
</script>

<template>
  <section v-if="contexte" class="accueil">
    <header>
      <img src="/logik.svg" alt="" width="60" height="60" />
      <div>
        <h1><span>{{ contexte.utilisateur.nom }}</span>, bienvenue dans l'application Logik</h1>
        <p class="env">{{ contexte.environnement === 'test' ? 'Test' : 'Acceptation' }}</p>
        <p>{{ contexte.version }}</p>
      </div>
    </header>
    <div class="tuiles">
      <button v-for="m in MODULES" :key="m.cle" :class="{ hors: m.colonnes.length === 0, ia: m.cle === 'ia' }" @click="ouvrir(m.cle, m.colonnes.length === 0, m.libelle)">
        <Icone :nom="m.icone as NomIcone" :taille="52" />{{ m.libelle }}
      </button>
    </div>
  </section>
</template>
