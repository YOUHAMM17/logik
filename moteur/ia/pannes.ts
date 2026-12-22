import type { Panne } from '../types.ts';

/** Pannes que le Centre QA peut injecter dans la copie isolée de l'application. */
export const PANNES: { cle: Panne; titre: string; effet: string }[] = [
  { cle: 'session', titre: 'Session expirée', effet: 'Les sessions meurent après une seconde et demie.' },
  { cle: 'droits', titre: 'Droits retirés', effet: 'Le compte de test perd deux écrans des Comptes à payer.' },
  { cle: 'taxe', titre: 'Taux de TVQ erroné', effet: 'Le moteur calcule la TVQ à 9,5 % : une vraie régression.' },
  { cle: 'libelle', titre: 'Bouton renommé', effet: '« Enregistrer » devient « Sauvegarder » dans la fiche facture.' },
  { cle: 'indisponible', titre: 'Application indisponible', effet: 'Le serveur répond 503 à toutes les demandes.' },
];
