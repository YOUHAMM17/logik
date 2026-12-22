<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { ouvrirSession } from '../api.ts';
import { chargerContexte } from '../session.ts';
import { avertir } from '../boites.ts';
import { COMPAGNIES } from '../../../moteur/semis.ts';
import type { Environnement } from '../../../moteur/types.ts';

const router = useRouter();
const utilisateur = ref('demo');
const environnement = ref<Environnement>('acceptation');
const compagnie = ref<string>(COMPAGNIES[0].cle);
const enCours = ref(false);

onMounted(() => { document.title = 'Connexion | Logik'; });

async function entrer(): Promise<void> {
  enCours.value = true;
  try {
    await ouvrirSession({ utilisateur: utilisateur.value, environnement: environnement.value, compagnie: compagnie.value });
    await chargerContexte();
    await router.push('/');
  } catch (e) {
    await avertir(e);
  } finally {
    enCours.value = false;
  }
}
</script>

<template>
  <div class="connexion" :data-theme="environnement">
    <main>
      <header>
        <img src="/logik.svg" alt="" width="112" height="112" />
        <div><h1>Logik</h1><p>Logiciel comptable</p></div>
      </header>
      <form @submit.prevent="entrer">
        <h2>Choisissez votre profil de démonstration</h2>
        <label for="profil">Profil :</label>
        <select id="profil" v-model="utilisateur">
          <option value="demo">Camille Démo, administrateur</option>
          <option value="gestion">Dominique Gestion, gestionnaire</option>
          <option value="commis">Alex Commis, accès restreint</option>
        </select>
        <label for="compagnie">Compagnie :</label>
        <select id="compagnie" v-model="compagnie"><option v-for="c in COMPAGNIES" :key="c.cle" :value="c.cle">{{ c.nom }}</option></select>
        <label for="environnement">Environnement :</label>
        <select id="environnement" v-model="environnement"><option value="acceptation">Acceptation</option><option value="test">Test</option></select>
        <button class="bouton principal" :disabled="enCours"><Icone nom="fleche" />Entrer en démo</button>
      </form>
      <p class="avis"><b>Prototype personnel, données fictives.</b> Aucun mot de passe n'est demandé et rien n'est transmis à un tiers. Projet non affilié à un éditeur de logiciel.</p>
    </main>
  </div>
</template>
