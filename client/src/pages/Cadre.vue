<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import BulleVisite from '../composants/BulleVisite.vue';
import { MODULES } from '../../../moteur/menus.ts';
import { appeler, jeton } from '../api.ts';
import { chargerContexte, contexte } from '../session.ts';
import { avertir, informer } from '../boites.ts';
import { enVisite } from '../visites.ts';
import type { NomIcone } from '../icones.ts';

const route = useRoute();
const router = useRouter();
const choixCompagnie = ref(false);

const actif = computed(() => {
  if (route.params.module) return String(route.params.module);
  const [, genre, cle] = route.path.split('/');
  if (!genre) return 'accueil';
  // « termes » figure dans deux modules : l'adresse précise lequel.
  if (route.query.module) return String(route.query.module);
  return MODULES.find((m) => m.colonnes.some((c) => c.elements.some((e) => typeof e === 'object' && 'pgm' in e && e.ecran?.type === genre && e.ecran.cle === cle)))?.cle ?? '';
});
const menu = ref<HTMLElement>();
/** Sur un petit écran, le menu défile : on garde l'onglet actif visible. */
async function montrerActif(): Promise<void> {
  await nextTick();
  menu.value?.querySelector('.actif')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
onMounted(montrerActif);
watch(actif, montrerActif);
const environnement = computed(() => (contexte.value?.environnement === 'test' ? 'Test' : 'Acceptation'));

async function ouvrirModule(cle: string): Promise<void> {
  const module = MODULES.find((m) => m.cle === cle)!;
  if (module.colonnes.length === 0) await informer(`Le module « ${module.libelle} » ne fait pas partie du prototype.`);
  else await router.push(`/menu/${cle}`);
}

async function changerCompagnie(e: Event): Promise<void> {
  try {
    await appeler('session.changerCompagnie', { compagnie: (e.target as HTMLSelectElement).value });
    await chargerContexte();
    choixCompagnie.value = false;
    await router.push('/');
  } catch (err) { await avertir(err); }
}

async function quitter(): Promise<void> {
  enVisite.value = null;
  await appeler('session.fermer', {}).catch(() => undefined);
  jeton.ecrire(null);
  contexte.value = null;
  await router.push('/connexion');
}
</script>

<template>
  <div v-if="contexte" class="cadre">
    <header class="barre">
      <img src="/logik.svg" alt="Logik" width="30" height="30" />
      <span class="compagnie">
        <select v-if="choixCompagnie" :value="contexte.compagnie.cle" aria-label="Compagnie" @change="changerCompagnie" @blur="choixCompagnie = false">
          <option v-for="c in contexte.compagnies" :key="c.cle" :value="c.cle">{{ c.nom }}</option>
        </select>
        <span v-else class="nom">{{ contexte.compagnie.nom }}</span>
        <button class="icone" title="Changer de compagnie" @click="choixCompagnie = !choixCompagnie"><Icone nom="echange" /></button>
      </span>
      <span class="droite">
        <Icone nom="utilisateur" /><b>{{ contexte.utilisateur.nom }}</b>
        <time>{{ contexte.aujourdhui }}</time>
        <button class="icone" title="Se déconnecter" @click="quitter"><Icone nom="quitter" /></button>
      </span>
    </header>
    <nav ref="menu" class="modules" aria-label="Modules">
      <RouterLink to="/" class="module" :class="{ actif: actif === 'accueil' }" title="Accueil"><Icone nom="accueil" :taille="24" /></RouterLink>
      <button v-for="m in MODULES" :key="m.cle" class="module" :class="{ actif: actif === m.cle, ia: m.cle === 'ia', hors: m.colonnes.length === 0 }" @click="ouvrirModule(m.cle)">
        <Icone :nom="m.icone as NomIcone" :taille="24" />{{ m.libelle }}
      </button>
    </nav>
    <main class="page"><RouterView :key="route.fullPath" /></main>
    <footer class="pied">
      <span>Prototype Logik {{ contexte.version }}, données fictives</span>
      <b>{{ environnement }}</b>
    </footer>
    <BulleVisite />
  </div>
</template>
