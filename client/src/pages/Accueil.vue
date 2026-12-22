<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { MODULES } from '../../../moteur/menus.ts';
import { contexte } from '../session.ts';
import type { NomIcone } from '../icones.ts';
import GraphiqueMois from '../composants/GraphiqueMois.vue';
import { appeler } from '../api.ts';
import { avertir, informer } from '../boites.ts';
import { formater } from '../../../moteur/montants.ts';
import { VISITES } from '../visites.ts';
import type { Reponse } from '../../../moteur/index.ts';

const router = useRouter();
const tableau = ref<Reponse<'tableau.lire'> | null>(null);
onMounted(async () => {
  document.title = `Accueil - ${contexte.value?.environnement === 'test' ? 'Test' : 'Acceptation'} - ${contexte.value?.version} | Logik`;
  try { tableau.value = await appeler('tableau.lire', {}); } catch (e) { await avertir(e); }
});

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
    <p class="invitation"><Icone nom="jouer" /><b>Première visite ?</b> <RouterLink to="/page/visites">Suivez une visite guidée selon votre métier</RouterLink> <span>({{ VISITES.map((v) => v.metier.toLowerCase()).join(', ') }})</span></p>
    <div v-if="tableau" class="tableau-bord">
      <div class="indicateurs"><RouterLink v-for="i in tableau.indicateurs" :key="i.titre" :to="i.lien"><span>{{ i.titre }}</span><b>{{ formater(i.montant) }} $</b></RouterLink></div>
      <div class="deux-tiers">
        <GraphiqueMois v-if="tableau.mois.length" :mois="tableau.mois" />
        <section class="a-faire"><h2>À faire</h2>
          <ul v-if="tableau.aFaire.length"><li v-for="a in tableau.aFaire" :key="a.titre"><RouterLink :to="a.lien"><b>{{ a.nombre }}</b><span>{{ a.titre }}<small>{{ formater(a.montant) }} $</small></span></RouterLink></li></ul>
          <p v-else class="vide">Rien n'attend.</p></section>
      </div>
    </div>
  </section>
</template>
