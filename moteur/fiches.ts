import type { FicheEssai } from './types.ts';

type Fiche = [id: string, pgm: string, priorite: 'P1' | 'P2', minutes: number, titre: string, etapes: string[], resultat: string, tests?: string[]];

/**
 * Catalogue des essais à refaire à chaque version. « tests » cite les titres exacts des tests Playwright :
 * un test unitaire vérifie qu'ils existent, pour qu'aucune couverture ne soit imaginaire.
 */
const CATALOGUE: Fiche[] = [
  ['GL-01', '10.20.201', 'P1', 8, 'Refuser une transaction non balancée', ['Ouvrir Grand Livre, Transactions au GL', 'Ajouter une transaction avec un débit de 100,00 et un crédit de 90,00', 'Enregistrer'], "L'avertissement 9007 indique un solde de 10,00.", ['GL-01 Refuser une transaction non balancée']],
  ['GL-02', '10.20.201', 'P1', 8, 'Inscrire une transaction balancée', ['Ouvrir Grand Livre, Transactions au GL', 'Ajouter une transaction de deux lignes égales', 'Enregistrer, puis la retrouver par sa description'], 'La transaction paraît dans la grille avec le bon montant.', ["Une transaction balancée s'inscrit au grand livre"]],
  ['GL-03', '10.20.201', 'P2', 10, 'Renverser une transaction', ['Ouvrir une transaction de source JG', 'Cliquer sur Renversement et confirmer', 'Ouvrir la nouvelle transaction', "Tenter de renverser une seconde fois la transaction d'origine"], "Débits et crédits sont inversés ; le second renversement de la transaction d'origine est refusé (9042)."],
  ['GL-04', '10.30.305', 'P1', 12, 'Balance de vérification équilibrée', ['Ouvrir Grand Livre, Balance de vérification', "Choisir l'exercice courant", 'Imprimer'], 'Les soldes totaux valent 0,00 et les débits égalent les crédits.', ['La balance de vérification balance']],
  ['GL-05', '10.30.304', 'P2', 15, "État des résultats et budget", ["Imprimer l'état des résultats", 'Comparer une ligne au budget du compte', 'Vérifier la colonne Disponible'], 'Disponible égale le budget moins le cumulatif.'],
  ['GL-06', '10.20.220', 'P1', 15, 'Bloquer la fermeture si une facture attend', ['Ouvrir Grand Livre, Fin de période', "Choisir la période d'une facture à approuver", 'Fermer la période'], "La fermeture est refusée et le contrôle « Factures approuvées » indique où aller.", ["Une période ne se ferme pas tant qu'une facture attend"]],
  ['GL-07', '10.20.210', 'P1', 25, 'Concilier le relevé bancaire', ['Ouvrir Grand Livre, Conciliation bancaire', "Importer le relevé d'exemple", 'Régler les lignes restantes', 'Conclure'], "L'écart tombe à 0,00 et la conclusion est acceptée ; elle est refusée tant qu'il reste une ligne.", ['Un relevé bancaire se concilie au cent près']],
  ['CAP-01', '30.10.101', 'P1', 10, 'Créer un fournisseur', ['Ouvrir Comptes à payer, Fournisseurs', 'Ajouter un fournisseur avec un code unique et un nom', 'Enregistrer', 'Rechercher le fournisseur par son nom'], 'La fenêtre se ferme sans avertissement et le fournisseur apparaît dans la grille.', ['CAP-01 Créer un fournisseur', 'Un fournisseur créé apparaît dans la grille']],
  ['CAP-02', '30.10.101', 'P2', 8, 'Refuser un numéro de TPS invalide', ['Ouvrir Comptes à payer, Fournisseurs', 'Ajouter un fournisseur avec code et nom', 'Saisir « 123 » comme numéro de TPS', 'Enregistrer'], "L'avertissement 9030 s'affiche et le fournisseur n'est pas créé.", ['CAP-02 Refuser un numéro de TPS invalide']],
  ['CAP-03', '30.20.201', 'P1', 15, 'Calculer la TPS et la TVQ', ['Ajouter une facture de 1 000,00 avant taxes', 'Vérifier la TVQ', 'Enregistrer avec un total de 1 149,75'], 'TVQ de 99,75 et facture inscrite à 1 149,75.', ['Une facture fournisseur calcule la TPS et la TVQ']],
  ['CAP-04', '30.20.201', 'P1', 8, "Contrôler le total d'une facture", ['Saisir la même facture avec un total de 1 194,75', 'Enregistrer'], "L'avertissement 9024 donne les deux montants.", ['Le total de la facture est contrôlé']],
  ['CAP-05', '30.20.202', 'P1', 20, 'Approuver une facture importante', ['Saisir une facture de plus de 5 000,00', "Tenter de l'approuver soi-même", "Se connecter avec un autre profil et l'approuver"], "L'auteur est refusé (9014) ; l'autre personne peut approuver.", ['Une facture importante exige une deuxième personne']],
  ['CAP-06', '30.20.203', 'P1', 20, 'Payer plusieurs factures en lot', ['Ouvrir Paiements en lot', 'Sélectionner deux factures du même fournisseur', 'Payer'], 'Un seul décaissement est créé et les deux soldes tombent à zéro.'],
  ['CAP-07', '30.20.205', 'P2', 10, 'Annuler un paiement', ['Ouvrir un décaissement', "Cliquer sur Annuler le paiement et confirmer"], 'La facture redevient à payer.'],
  ['CAP-08', '30.30.303', 'P2', 15, 'Âge des comptes à payer', ["Imprimer l'âge des comptes à payer", 'Imprimer la vérification des auxiliaires'], 'Les deux totaux concordent.'],
  ['CAR-01', '20.10.101', 'P2', 8, 'Détruire un client sans transaction', ['Ouvrir Comptes à recevoir, Clients', 'Ajouter un client avec un code unique', 'Le rechercher et le sélectionner', 'Cliquer sur Détruire et confirmer'], 'Le client disparaît de la grille, même avec le statut « Tous ».', ['CAR-01 Détruire un client sans transaction', 'Un client se crée, puis se détruit']],
  ['CAR-02', '20.20.202', 'P1', 20, 'Solder une facture par encaissement', ['Facturer un client', 'Encaisser le montant exact et le distribuer', 'Rouvrir la facture'], 'La facture passe au statut Encaissée.', ['Un encaissement solde la facture du client']],
  ['CAR-03', '20.20.202', 'P2', 12, 'Signaler un encaissement non distribué', ['Encaisser un montant sans le distribuer', 'Ouvrir la grille des encaissements'], 'La ligne est en rouge et Distribué vaut Non.'],
  ['CAR-04', '20.30.303', 'P2', 12, 'États de compte', ['Imprimer les états de compte', 'Comparer un client à ses factures ouvertes'], 'Le solde à payer égale la somme des factures ouvertes.'],
  ['PAI-01', '50.20.201', 'P1', 25, 'Traiter une paie', ['Ouvrir Paie, Traitement de la paie', 'Ajouter des heures supplémentaires à un employé', 'Calculer, puis inscrire'], 'Le net égale le brut moins les retenues et la paie paraît dans la grille.', ["Une paie se calcule et s'inscrit"]],
  ['PAI-02', '50.20.202', 'P2', 10, 'Annuler une paie', ['Ouvrir une paie', "Cliquer sur Annuler la paie et confirmer"], 'Une écriture inverse est inscrite à la date du jour.'],
  ['PAI-03', '50.30.301', 'P2', 15, 'Journal des salaires', ['Imprimer le journal du mois', 'Comparer le total brut au compte 611000'], 'Les deux montants concordent.'],
  ['SYS-01', '80.10.162', 'P1', 12, 'Désactiver un utilisateur', ["Ouvrir la fiche d'Alex Commis et décocher Actif", 'Tenter de se connecter avec ce profil'], 'La connexion est refusée et ses sessions ouvertes prennent fin.'],
  ['SYS-02', '80.30.370', 'P1', 12, "Retrouver une modification dans la piste d'audit", ["Modifier la ville d'un fournisseur", "Ouvrir la piste d'audit", 'Ouvrir la dernière entrée'], "L'ancienne et la nouvelle valeur sont affichées, avec l'auteur.", ["La piste d'audit montre l'ancienne et la nouvelle valeur"]],
  ['SYS-03', '80.10.162', 'P2', 8, 'Changer de compagnie', ['Changer de compagnie dans la barre du haut', 'Ouvrir la grille des fournisseurs'], "Les données affichées sont celles de la nouvelle compagnie."],
];

export const FICHES: FicheEssai[] = CATALOGUE.map(([id, pgm, priorite, minutes, titre, etapes, resultat, tests = []]) => ({
  id, pgm, priorite, minutes, titre, etapes, resultat, tests, preconditions: 'Profil administrateur, données de départ.',
}));
