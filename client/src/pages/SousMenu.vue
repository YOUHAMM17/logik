<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { MODULES, type ElementMenu } from '../../../moteur/menus.ts';
import { contexte } from '../session.ts';
import { informer } from '../boites.ts';

const props = defineProps<{ module: string }>();
const router = useRouter();
const module = computed(() => MODULES.find((m) => m.cle === props.module));
onMounted(() => { document.title = `${module.value?.libelle ?? 'Menu'} | Logik`; });

/** Un écran refusé à l'utilisateur disparaît du menu ; le moteur le refuse aussi de son côté. */
const permis = (e: ElementMenu) => !contexte.value?.restrictions.includes(e.pgm);

async function ouvrir(e: ElementMenu): Promise<void> {
  if (!e.ecran) await informer(`« ${e.libelle} » figure au menu pour la fidélité, mais n'est pas programmé dans le prototype.`);
  else await router.push({ path: `/${e.ecran.type}/${e.ecran.cle}`, ...(e.ecran.cle === 'termes' ? { query: { module: props.module } } : {}) });
}
</script>

<template>
  <section v-if="module" class="sous-menu">
    <div v-for="c in module.colonnes" :key="c.titre" class="colonne">
      <h2>{{ c.titre }}</h2>
      <ul>
        <template v-for="(e, i) in c.elements" :key="i">
          <li v-if="e === 'filet'" class="filet" role="separator" />
          <li v-else-if="'titre' in e" class="titre">{{ e.titre }}</li>
          <li v-else-if="permis(e)" :class="{ hors: !e.ecran }"><button :title="e.pgm" @click="ouvrir(e)">{{ e.libelle }}</button></li>
        </template>
      </ul>
    </div>
  </section>
</template>
