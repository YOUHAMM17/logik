import { createRouter, createWebHashHistory } from 'vue-router';
import { jeton } from './api.ts';
import { chargerContexte, contexte } from './session.ts';
import Cadre from './pages/Cadre.vue';

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/connexion', component: () => import('./pages/Connexion.vue') },
    {
      path: '/',
      component: Cadre,
      children: [
        { path: '', component: () => import('./pages/Accueil.vue') },
        { path: 'menu/:module', component: () => import('./pages/SousMenu.vue'), props: true },
        { path: 'grille/:grille', component: () => import('./pages/Grille.vue'), props: true },
        { path: 'rapport/:rapport', component: () => import('./pages/CriteresRapport.vue'), props: true },
        { path: 'page/paiementsLot', component: () => import('./pages/PaiementsLot.vue') },
        { path: 'page/reinitialiser', component: () => import('./pages/Reinitialiser.vue') },
        { path: 'page/saisieIA', component: () => import('./ia/SaisieIA.vue') },
        { path: 'page/comparaison', component: () => import('./ia/Comparaison.vue') },
        { path: 'page/centreQA', component: () => import('./ia/CentreQA.vue') },
        { path: 'page/generateur', component: () => import('./ia/Generateur.vue') },
        { path: 'page/methode', component: () => import('./ia/Methode.vue') },
        { path: 'page/journalIA', component: () => import('./ia/JournalIA.vue') },
      ],
    },
    { path: '/fiche/:type/:cle?', component: () => import('./fiches/Fiche.vue'), props: true },
    { path: '/visualiseur/:rapport', component: () => import('./pages/Visualiseur.vue'), props: true },
    { path: '/:reste(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (vers) => {
  if (vers.path === '/connexion') return true;
  if (!jeton.lire()) return '/connexion';
  if (!contexte.value) {
    try { await chargerContexte(); } catch (e) {
      // 401 : la boîte « session expirée » prend le relais ; sinon on revient à la connexion.
      if ((e as { statut?: number }).statut !== 401) return '/connexion';
      return false;
    }
  }
  return true;
});
