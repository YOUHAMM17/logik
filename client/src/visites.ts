import { ref } from 'vue';
import { EDITION } from './api.ts';
import { contexte } from './session.ts';
import { pgmDe } from '../../moteur/menus.ts';

export interface Etape {
  route: string;
  /** Sélecteur de l'élément à mettre en évidence, une fois la page affichée. */
  cible?: string;
  titre: string;
  texte: string;
}
export interface Visite { cle: string; metier: string; promesse: string; minutes: number; etapes: Etape[] }

/** Une visite par métier : chacun voit d'abord ce qui change dans son propre travail. */
export const VISITES: Visite[] = [
  {
    cle: 'direction', metier: 'Direction', promesse: "Poser une question, obtenir une réponse avec ses sources, et savoir si une version est prête.", minutes: 3,
    etapes: [
      { route: '/', cible: '.tableau-bord', titre: "L'état des affaires", texte: "Quatre montants, douze mois et ce qui attend une décision. Survolez un mois pour le détail. Tout vient du grand livre, rien n'est saisi à part." },
      { route: '/page/questions', cible: '.suggestions', titre: 'Demander en français', texte: "Cliquez sur « Qui nous doit de l'argent, et depuis quand ? ». La réponse arrive avec le tableau d'où elle sort. Un montant sans source serait signalé." },
      { route: '/page/approbations', cible: '.defilement', titre: 'Une décision à deux', texte: "Une facture importante attend l'accord d'une autre personne que celle qui l'a saisie. Le logiciel refuse le raccourci, même à l'administrateur." },
      { route: '/page/campagne', cible: '.avis-version', titre: 'La version est-elle prête ?', texte: "L'avis est calculé par une règle écrite, pas par une impression. Le bilan se rédige ensuite en un clic." },
      { route: '/page/methode', titre: 'Comment cela a été fait', texte: "Qui a décidé quoi, ce que l'IA a écrit, et ce qui a été vérifié. Les limites y sont aussi." },
    ],
  },
  {
    cle: 'comptabilite', metier: 'Comptabilité', promesse: "Suivre une facture de sa lecture jusqu'à la fermeture du mois.", minutes: 5,
    etapes: [
      { route: '/page/saisieIA', cible: '.document .choix', titre: "Lire une facture", texte: "Choisissez un exemple ou une photo, puis « Analyser la facture ». L'IA propose une saisie ; les règles comptables la contrôlent avant vous." },
      { route: '/page/questions', cible: '.suggestions', titre: 'Chercher les doublons', texte: "« Y a-t-il des factures fournisseurs en double ? » en trouve un, dont le numéro ne diffère que d'une lettre." },
      { route: '/page/approbations', cible: '.defilement', titre: 'Faire approuver', texte: "Sélectionnez une facture, puis approuvez-la ou refusez-la avec un motif. Un refus s'annule par écriture inverse : rien ne s'efface." },
      { route: '/page/traitementPaie', cible: '.defilement', titre: 'Préparer la paie', texte: "Ajustez les heures, calculez, puis inscrivez. Les taux sont fictifs, mais l'écriture au grand livre est complète." },
      { route: '/page/conciliation', cible: '.document .choix', titre: 'Concilier la banque', texte: "Chargez le relevé d'exemple et importez-le. Le code apparie presque tout ; l'IA explique le reste. L'écart doit tomber à zéro." },
      { route: '/page/finPeriode', cible: '.controles', titre: 'Fermer le mois', texte: "Huit contrôles. Ceux en rouge bloquent la fermeture et mènent à l'écran à corriger." },
    ],
  },
  {
    cle: 'soutien', metier: 'Soutien', promesse: "Traiter un billet, retrouver la cause, et transmettre un vrai défaut à la QA.", minutes: 4,
    etapes: [
      { route: '/page/billets', cible: '.suggestions', titre: "Analyser un billet", texte: "Commencez par B-2041. L'analyse reconnaît le message, explique la cause probable et prépare une réponse que vous relisez." },
      { route: '/page/finPeriode', cible: '.controles', titre: 'Vérifier la cause', texte: "Voici l'écran dont parle le client. Le contrôle en rouge confirme l'analyse : une facture attend son approbation." },
      { route: '/grille/audit', cible: '.defilement', titre: 'Qui a changé quoi ?', texte: "Double-cliquez sur une entrée : chaque champ modifié y figure avec sa valeur d'avant et d'après." },
      { route: '/grille/utilisateurs', cible: '.defilement', titre: 'Un écran a disparu ?', texte: "Souvent, c'est un droit retiré. La fiche de l'utilisateur liste les écrans refusés." },
      { route: '/page/billets', cible: '.suggestions', titre: 'Un vrai défaut', texte: "Analysez B-2043, puis « Transmettre à la QA » : une fiche d'essai s'ajoute à la campagne en cours, sans rien retaper." },
    ],
  },
  {
    cle: 'qa', metier: 'Assurance qualité', promesse: "Un tour de roue où les machines répètent et où les personnes jugent.", minutes: 6,
    etapes: [
      { route: '/page/campagne', cible: '.importer', titre: 'Le tour de roue', texte: "Choisissez l'exécution sans panne, puis « Verser les résultats ». Les fiches automatisées se cochent, sans toucher aux constats des testeurs." },
      { route: '/page/centreQA', cible: '.executions', titre: 'Plusieurs échecs, une cause', texte: "Ouvrez « Session expirée ». Toute la suite échoue, et pourtant l'application va bien. Le tri le dit, preuves à l'appui." },
      { route: '/page/generateur', cible: '.document .deux', titre: "D'une fiche à un test", texte: "La fiche manuelle devient un test Playwright. Cinq contrôles, puis votre relecture, avant toute exécution." },
      { route: '/page/testeur', cible: '.document form', titre: 'Un testeur qui ne se lasse pas', texte: "Cachez un défaut et lancez l'essai. L'IA exécute la fiche sur une copie isolée, sans savoir qu'un défaut existe. Le code dit ensuite si elle a vu juste." },
      { route: '/page/comparaison', titre: 'Acceptation contre Test', texte: "Lancez la comparaison. Un compte affiche le même total des deux côtés, alors que deux de ses transactions sont fausses." },
      { route: '/page/campagne', cible: '.avis-version', titre: 'La décision', texte: "Aucun échec et toutes les fiches P1 réussies : sinon, la campagne ne se ferme pas." },
    ],
  },
  {
    cle: 'developpement', metier: 'Développement', promesse: "Voir ce qu'un agent de programmation produit quand on lui impose des règles.", minutes: 4,
    etapes: [
      { route: '/page/methode', cible: '.chiffres', titre: 'Les chiffres', texte: "Ils sont comptés par un script à chaque version, tests compris." },
      { route: '/page/centreQA', cible: '.executions', titre: 'Un échec exploitable', texte: "« Taux de TVQ erroné » est une vraie régression. Le rapport donne la valeur attendue, la valeur reçue et l'écran au moment de l'échec." },
      { route: '/grille/audit', cible: '.defilement', titre: "Un audit qu'on ne peut pas oublier", texte: "Il est déduit en comparant les données avant et après chaque action. Une nouvelle fonction y apparaît d'elle-même, et chacun n'y voit que ce que son profil permet." },
      { route: '/page/journalIA', titre: 'Chaque appel est tracé', texte: 'Modèle, durée, jetons et coût estimé, sans le contenu des demandes.' },
      { route: '/page/methode', titre: 'La suite', texte: "Le code se consulte sur demande. Le fichier CLAUDE.md contient les règles données à l'agent, et docs/SUITE.md les prochains ajouts." },
    ],
  },
];

/** Dans l'édition locale, ces écrans lancent des programmes : ils sont réservés à l'administrateur. */
const RESERVES = ['/page/centreQA', '/page/generateur', '/page/journalIA'];
/** Une visite saute les écrans que le profil n'a pas le droit d'ouvrir. */
export function etapesPermises(v: Visite): Etape[] {
  const c = contexte.value;
  if (!c) return [];
  return v.etapes.filter((e) => !c.restrictions.includes(pgmDe(e.route) ?? '') && !(EDITION === 'locale' && c.utilisateur.role !== 'admin' && RESERVES.includes(e.route)));
}

export const enVisite = ref<{ visite: Visite; etape: number } | null>(null);
