<script setup lang="ts">
import { computed, onMounted } from 'vue';
import donnees from '../bancs.json';
import { compter } from '../../../moteur/texte.ts';

interface CasNote { tache: string; nom: string; etat: string; secondes: number; detail: string }
const banc = donnees as { date: string; poste: string; modeles: { nom: string; modele: string; taille: string; mediane: number; cas: CasNote[] }[] };
const TACHES = [['saisie', 'Factures'], ['billets', 'Billets'], ['questions', 'Questions'], ['tri', 'Tri des échecs'], ['ecarts', 'Écarts']] as const;
const ETATS = { juste: ['Juste', 'succes'], signalee: ['Fausse, signalée', 'attention'], inapercue: ['Fausse, inaperçue', 'erreur'] } as const;
type Etat = keyof typeof ETATS;
const modeles = computed(() => banc.modeles.map((m) => {
  const n = (f: (c: CasNote) => boolean) => m.cas.filter(f).length;
  return {
    ...m, total: m.cas.length, justes: n((c) => c.etat === 'juste'), signalees: n((c) => c.etat === 'signalee'), inapercues: n((c) => c.etat === 'inapercue'),
    taches: TACHES.map(([cle]) => `${n((c) => c.tache === cle && c.etat === 'juste')} / ${n((c) => c.tache === cle)}`),
  };
}).sort((a, b) => b.justes - a.justes || a.inapercues - b.inapercues));
const duree = (s: number) => (s < 60 ? `${s}\u00a0s` : `${Math.floor(s / 60)}\u00a0min\u00a0${String(s % 60).padStart(2, '0')}`);
onMounted(() => { document.title = "Banc d'essai des modèles | Logik"; });
</script>

<template>
  <section class="document">
    <h1>Banc d'essai des modèles</h1>
    <p>Faut-il un gros modèle ? Des modèles ouverts ont fait les vraies tâches de Logik, sur des cas dont la bonne réponse est connue. Une erreur signalée est bloquée ou affichée par les contrôles ; une erreur inaperçue ne serait vue que par la personne qui relit.</p>
    <p><b>À retenir.</b> Gemma 4 26B, le modèle branché à ce site, réussit le plus de cas et répond en quelques secondes. Sur un simple poste, Qwen3.5 4B est le meilleur candidat : il lit les cinq factures sans faute. Aucun n'est assez fiable pour répondre aux billets sans relecture, et les trois plus faibles n'ont pas signalé la tentative de fraude.</p>
    <div class="defile"><table class="lignes">
      <thead><tr><th>Modèle</th><th>Taille</th><th class="montant">Justes</th><th class="montant">Fausses, signalées</th><th class="montant">Fausses, inaperçues</th><th v-for="[k, t] in TACHES" :key="k" class="montant">{{ t }}</th><th class="montant">Durée médiane</th></tr></thead>
      <tbody><tr v-for="m in modeles" :key="m.modele"><td><b>{{ m.nom }}</b></td><td>{{ m.taille }}</td><td class="montant"><b>{{ m.justes }} / {{ m.total }}</b></td><td class="montant">{{ m.signalees }}</td><td class="montant">{{ m.inapercues }}</td><td v-for="(t, i) in m.taches" :key="i" class="montant">{{ t }}</td><td class="montant">{{ duree(m.mediane) }}</td></tr></tbody>
    </table></div>
    <p class="aide">Les modèles « hébergé » tournent chez Cloudflare ; les six autres, sur un poste de {{ banc.poste }} : leurs durées ne se comparent pas. Essais des 22 et 23 décembre 2026, une seule fois par cas, à température zéro. C'est un petit échantillon : il écarte les mauvais candidats, il ne départage pas deux bons. Claude n'a pas encore passé ce banc.</p>
    <h2>Comment lire ces résultats</h2>
    <ul>
      <li><b>C'est le second passage.</b> Au premier, tous les modèles échouaient aux mêmes endroits. La cause était dans Logik, pas chez eux : le sens des champs ne leur parvenait pas. Les consignes ont été corrigées, puis tout a été refait. Les modèles hébergés n'ont fait que ce second passage. Les questions de Gemma 4 26B ont été refaites après une précision sur les factures et leurs paiements, et l'ajout de totaux calculés par Logik.</li>
      <li><b>Des cas jamais vus.</b> Six cas sur {{ banc.modeles[0]?.cas.length }} n'existent pas dans l'application, pour ne pas récompenser des exemples connus.</li>
      <li><b>Le corrigé a été relu lui aussi.</b> Les réponses des six modèles essayés sur le poste ont été relues une à une. Le corrigé était trop sévère à trois endroits et trop indulgent à trois autres ; tous les modèles ont été notés avec la version corrigée.</li>
      <li><b>Le banc a amélioré Logik.</b> Trois contrôles ont été ajoutés après lecture des erreurs : message cité puis oublié, anomalie sans fiche d'essai, transaction laissée sans explication. Les erreurs signalées en tiennent compte. Logik coupait aussi toute réponse de plus de 5 minutes : c'est corrigé, et le seul cas touché, chez Granite, a été refait.</li>
      <li><b>Ce qui n'est pas noté :</b> le style, les remarques inutiles ou fausses ajoutées à une réponse par ailleurs juste, et l'exactitude des explications d'écarts : le banc vérifie seulement qu'aucune transaction n'est oubliée.</li>
    </ul>
    <h2>Le détail</h2>
    <details v-for="m in modeles" :key="m.modele" class="source">
      <summary>{{ m.nom }} <small>({{ compter(m.signalees + m.inapercues, 'réponse fausse') }})</small></summary>
      <div class="defile"><table class="lignes"><thead><tr><th>Cas</th><th>Résultat</th><th>Ce qui manque</th><th class="montant">Durée</th></tr></thead>
        <tbody><tr v-for="c in m.cas" :key="c.tache + c.nom"><td>{{ c.nom }}</td><td :class="ETATS[c.etat as Etat][1]">{{ ETATS[c.etat as Etat][0] }}</td><td>{{ c.detail }}</td><td class="montant">{{ duree(c.secondes) }}</td></tr></tbody></table></div>
    </details>
  </section>
</template>
