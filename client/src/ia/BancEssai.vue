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
const duree = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`);
onMounted(() => { document.title = "Banc d'essai des modèles | Logik"; });
</script>

<template>
  <section class="document">
    <h1>Banc d'essai des modèles</h1>
    <p>Faut-il un gros modèle ? De petits modèles ouverts ont fait les vraies tâches de Logik, sur des cas dont la bonne réponse est connue. Une erreur signalée est bloquée ou affichée par les contrôles ; une erreur inaperçue ne serait vue que par la personne qui relit.</p>
    <div class="defile"><table class="lignes">
      <thead><tr><th>Modèle</th><th>Taille</th><th class="montant">Justes</th><th class="montant">Fausses, signalées</th><th class="montant">Fausses, inaperçues</th><th v-for="[k, t] in TACHES" :key="k" class="montant">{{ t }}</th><th class="montant">Durée médiane</th></tr></thead>
      <tbody><tr v-for="m in modeles" :key="m.modele"><td><b>{{ m.nom }}</b></td><td>{{ m.taille }}</td><td class="montant"><b>{{ m.justes }} / {{ m.total }}</b></td><td class="montant">{{ m.signalees }}</td><td class="montant">{{ m.inapercues }}</td><td v-for="(t, i) in m.taches" :key="i" class="montant">{{ t }}</td><td class="montant">{{ duree(m.mediane) }}</td></tr></tbody>
    </table></div>
    <p class="aide">Essai du {{ banc.date }} sur un poste de {{ banc.poste }}, une seule fois par cas, à température zéro. C'est un petit échantillon : il écarte les mauvais candidats, il ne départage pas deux bons. Claude n'a pas encore passé ce banc.</p>
    <h2>Le détail</h2>
    <details v-for="m in modeles" :key="m.modele" class="source">
      <summary>{{ m.nom }} <small>({{ compter(m.signalees + m.inapercues, 'réponse fausse') }})</small></summary>
      <div class="defile"><table class="lignes"><thead><tr><th>Cas</th><th>Résultat</th><th>Ce qui manque</th><th class="montant">Durée</th></tr></thead>
        <tbody><tr v-for="c in m.cas" :key="c.tache + c.nom"><td>{{ c.nom }}</td><td :class="ETATS[c.etat as Etat][1]">{{ ETATS[c.etat as Etat][0] }}</td><td>{{ c.detail }}</td><td class="montant">{{ duree(c.secondes) }}</td></tr></tbody></table></div>
    </details>
  </section>
</template>
