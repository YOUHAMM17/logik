<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import ChampCode from '../composants/ChampCode.vue';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { ouvrirFenetre } from '../fenetres.ts';
import { contexte, periodeCourante } from '../session.ts';
import { elementsDe, MODULES } from '../../../moteur/menus.ts';
import { libellePeriode } from '../../../moteur/dates.ts';
import { RAPPORTS_DU_JOUR, validerPourRapport, type Criteres } from '../../../moteur/rapports.ts';
import type { NomIcone } from '../icones.ts';
import type { Reponse } from '../../../moteur/index.ts';

const props = defineProps<{ rapport: string }>();
const router = useRouter();
const module = computed(() => MODULES.find((m) => elementsDe(m).some((e) => e.ecran?.type === 'rapport' && e.ecran.cle === props.rapport)));
const titre = computed(() => module.value && elementsDe(module.value).find((e) => e.ecran?.cle === props.rapport)!.libelle);
const listes = ref<Reponse<'listes.lire'> | null>(null);
const parPeriode = computed(() => !RAPPORTS_DU_JOUR.includes(props.rapport));
const parCompte = computed(() => ['balance', 'analyseComptes', 'planComptable', 'journalGL', 'etatResultats'].includes(props.rapport));
const avecZeros = computed(() => ['balance', 'analyseComptes', 'etatResultats', 'bilan'].includes(props.rapport));

const initiaux = (): Required<Criteres> => ({
  dePeriode: props.rapport === 'analyseComptes' ? periodeCourante() : `${periodeCourante().slice(0, 4)}-01`,
  aPeriode: periodeCourante(), duCompte: props.rapport === 'analyseComptes' ? '631000' : '', auCompte: props.rapport === 'analyseComptes' ? '633000' : '', zeros: false,
});
const c = ref(initiaux());
const periodes = computed(() => listes.value?.periodes.map((p) => `${p.annee}-${String(p.mois).padStart(2, '0')}`) ?? []);

onMounted(async () => {
  document.title = `${titre.value} | Logik`;
  try { listes.value = await appeler('listes.lire', {}); } catch (e) { await avertir(e); }
});

async function imprimer(): Promise<void> {
  try { validerPourRapport(props.rapport, c.value); } catch (e) { await avertir(e); return; }
  const q = new URLSearchParams({ de: c.value.dePeriode, a: c.value.aPeriode, du: c.value.duCompte, au: c.value.auCompte, zeros: c.value.zeros ? '1' : '' });
  ouvrirFenetre(router, `/visualiseur/${props.rapport}?${q}`, 1100, 860);
}
</script>

<template>
  <form v-if="listes && module" class="criteres" @submit.prevent="imprimer">
    <header><Icone :nom="module.icone as NomIcone" :taille="26" /><h1>{{ titre }}</h1>
      <button type="button" class="icone" title="Fermer" @click="router.push(`/menu/${module.cle}`)"><Icone nom="fermer" /></button></header>
    <div class="corps">
      <h2>Critères de sélection</h2>
      <p v-if="!parPeriode && !parCompte">Ce rapport présente la situation au {{ contexte?.aujourdhui }}.</p>
      <div v-if="parPeriode" class="rangee">
        <label for="de">De la période :</label><select id="de" v-model="c.dePeriode"><option v-for="p in periodes" :key="p" :value="p">{{ libellePeriode(p) }}</option></select>
        <label for="a">À la période :</label><select id="a" v-model="c.aPeriode"><option v-for="p in periodes" :key="p" :value="p">{{ libellePeriode(p) }}</option></select>
      </div>
      <div v-if="parCompte" class="rangee">
        <label for="du">Du compte GL :</label><ChampCode id="du" v-model="c.duCompte" titre="Comptes du GL" :options="listes.comptes" sans-nom />
        <label for="au">Au compte GL :</label><ChampCode id="au" v-model="c.auCompte" titre="Comptes du GL" :options="listes.comptes" sans-nom />
      </div>
      <template v-if="avecZeros"><h2>Format d'impression</h2>
        <label class="case"><input v-model="c.zeros" type="checkbox" /> Inclure les comptes à zéro</label></template>
    </div>
    <footer><b>{{ contexte?.compagnie.nom }}</b>
      <span><button class="bouton"><Icone nom="imprimer" :taille="16" />Imprimer</button>
        <button type="button" class="bouton" @click="c = initiaux()"><Icone nom="retablir" :taille="16" />Réinitialiser</button>
        <button type="button" class="bouton" @click="router.push(`/menu/${module.cle}`)"><Icone nom="fermer" :taille="16" />Fermer</button></span></footer>
  </form>
</template>
