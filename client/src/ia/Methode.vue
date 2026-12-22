<script setup lang="ts">
import { onMounted } from 'vue';
import mesures from '../mesures.json';

onMounted(() => { document.title = 'Comment Logik a été construit | Logik'; });
const n = (v: number) => v.toLocaleString('fr-CA');
const chiffres = [
  { valeur: n(mesures.moteur + mesures.interface + mesures.serveur), nom: "lignes de code d'application" },
  { valeur: n(mesures.tests), nom: 'lignes de code de test' },
  { valeur: n(mesures.unitaires), nom: 'tests unitaires' },
  { valeur: n(mesures.scenarios), nom: 'scénarios dans un vrai navigateur' },
];
const roles = [
  { qui: "L'auteur", quoi: "Fixe l'objectif, la portée et le public. Apporte l'expérience QA : les fausses régressions, les sessions qui expirent, les « conformes » trompeurs. Décide de ce qui est publié." },
  { qui: 'Claude Code', quoi: "Étudie l'ergonomie visée, propose l'architecture, écrit le code, les tests et la documentation, puis corrige à partir des résultats." },
  { qui: 'Les contrôles', quoi: "Compilateur strict, tests, invariants comptables. Ils tranchent : une affirmation sans preuve exécutée ne compte pas." },
];
const decisions = [
  ["L'IA propose, le code contrôle, l'humain approuve", "Une facture lue par l'IA passe par les mêmes règles que la saisie manuelle. Un montant absent du texte est signalé, et l'enregistrement exige alors une confirmation."],
  ["Le code trouve, l'IA explique", "Les écarts entre environnements sont calculés, jamais devinés. Une explication qui cite une transaction inexistante est écartée."],
  ['Le tri ne connaît pas la panne', "Le nom de la panne simulée n'est jamais transmis aux règles ni à l'IA. Un test le vérifie."],
  ['On dit toujours d\'où vient une réponse', "Direct, enregistré ou secours : la mention est affichée au-dessus de chaque résultat."],
  ["L'IA lit avec vos droits", "Une question posée à Logik passe par la même vérification d'accès qu'un clic. Un montant de la réponse qui n'est dans aucun tableau consulté est signalé."],
  ["L'audit ne dépend de personne", "La piste d'audit est déduite en comparant les données avant et après chaque action. Un oubli de programmation ne peut pas la contourner."],
  ['Un seul moteur, deux éditions', "Les mêmes règles comptables tournent dans le navigateur et sur le serveur local. Les mêmes tests valident les deux."],
];
</script>

<template>
  <section class="document">
    <h1>Comment Logik a été construit</h1>
    <p>Logik a été écrit avec Claude Code, un agent de programmation, sous la direction de son auteur. Cette page dit qui a fait quoi.</p>
    <dl class="chiffres"><div v-for="c in chiffres" :key="c.nom"><dd>{{ c.valeur }}</dd><dt>{{ c.nom }}</dt></div></dl>
    <h2>Qui fait quoi</h2>
    <dl class="fiche-lue espace"><template v-for="r in roles" :key="r.qui"><dt>{{ r.qui }}</dt><dd>{{ r.quoi }}</dd></template></dl>
    <h2>Sept décisions de conception</h2>
    <ol class="decisions"><li v-for="[titre, texte] in decisions" :key="titre"><b>{{ titre }}.</b> {{ texte }}</li></ol>
    <h2>Limites connues</h2>
    <ul class="decisions">
      <li>Les éléments grisés des menus sont là pour la fidélité ; ils ne sont pas programmés.</li>
      <li>Les taux de récupération des taxes et les taux de retenue de la paie sont fictifs.</li>
      <li>La piste d'audit conserve les 300 dernières actions.</li>
      <li>Il n'y a pas de vraie authentification : les profils servent à la démonstration.</li>
      <li>Un encaissement non distribué ne peut pas être appliqué plus tard : il faut l'annuler et le ressaisir.</li>
      <li>Logik n'est pas conçu pour de vraies données comptables.</li>
    </ul>
    <p>Code source : <a href="https://github.com/YOUHAMM17/logik" target="_blank" rel="noopener">github.com/YOUHAMM17/logik</a></p>
  </section>
</template>
