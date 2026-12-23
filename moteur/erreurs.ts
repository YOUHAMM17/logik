/** Erreur métier affichée dans la boîte AVERTISSEMENT, avec un numéro stable pour les tests. */
export class ErreurMetier extends Error {
  readonly code: number;
  readonly statut: number;
  constructor(code: number, message: string, statut = 422) {
    super(message);
    this.name = 'ErreurMetier';
    this.code = code;
    this.statut = statut;
  }
}

/**
 * Catalogue unique des messages. Les numéros sont propres à Logik (série 9000).
 * Un test vérifie que chaque numéro n'apparaît qu'une fois.
 */
export const MESSAGES = {
  VIDE: [9001, "'{0}' ne doit pas être vide."],
  EXISTE: [9002, "Le code '{0}' existe déjà."],
  DATE: [9003, "'{0}' n'est pas une date valide (AAAA-MM-JJ)."],
  PERIODE_FERMEE: [9004, 'La période {0} est fermée ou inexistante.'],
  COMPTE_INCONNU: [9005, "Le compte GL '{0}' n'existe pas."],
  COMPTE_INACTIF: [9006, 'Le compte GL {0} est inactif.'],
  NON_BALANCEE: [9007, "La transaction n'est pas balancée. Solde : {0}."],
  LIGNES: [9008, 'La transaction doit contenir au moins deux lignes.'],
  LIGNE_DEUX_COTES: [9009, 'La ligne {0} ne peut pas avoir un débit et un crédit.'],
  COMPTE_CONTROLE: [9010, "Impossible de détruire ou rendre inactif le compte GL {0}, il est utilisé dans : {1}."],
  COMPTE_MOUVEMENT: [9011, 'Impossible de détruire le compte GL {0}, il contient des transactions.'],
  COMPTE_AUXILIAIRE: [9012, 'Le compte {0} est tenu par un auxiliaire. Passez par les factures et les paiements.'],
  PERIODE_CONTROLES: [9013, 'Impossible de fermer la période {0}. {1}'],
  SEPARATION: [9014, 'Séparation des tâches : vous ne pouvez pas approuver une facture que vous avez saisie.'],
  NON_APPROUVABLE: [9015, "La facture {0} n'est pas en attente d'approbation."],
  FOURNISSEUR_INCONNU: [9020, "Le fournisseur '{0}' n'existe pas."],
  FOURNISSEUR_INACTIF: [9021, 'Le fournisseur {0} est inactif.'],
  FOURNISSEUR_UTILISE: [9022, 'Impossible de détruire le fournisseur {0}, il possède des transactions.'],
  FACTURE_DOUBLE: [9023, 'La facture {0} existe déjà pour ce fournisseur.'],
  FACTURE_TOTAL: [9024, 'Le montant total ({0}) ne correspond pas à la somme des lignes et des taxes ({1}).'],
  FACTURE_LIGNES: [9025, 'La facture doit contenir au moins une ligne.'],
  FACTURE_PAYEE: [9026, "Impossible d'annuler la facture {0}, un paiement y est appliqué."],
  MONTANT: [9027, 'Le montant de la ligne {0} est invalide.'],
  COMPTE_INTERDIT: [9028, "Le compte {0} ({1}) ne peut pas recevoir une ligne de facture."],
  TPS: [9030, 'Format invalide pour le numéro de TPS (9 chiffres, RT, 4 chiffres).'],
  TVQ: [9031, 'Format invalide pour le numéro de TVQ (10 chiffres, TQ, 4 chiffres).'],
  NEQ: [9032, "Le numéro d'entreprise du Québec doit avoir 10 chiffres et commencer par 11, 22, 33 ou 88."],
  COURRIEL: [9033, 'Adresse de courriel invalide.'],
  SAISIE_MONTANT: [9034, "« {0} » n'est pas un montant valide. Exemple : 1 234,56."],
  EXERCICE: [9035, 'Ce rapport porte sur un seul exercice : choisissez deux périodes de la même année.'],
  PAIEMENT_VIDE: [9040, 'Sélectionnez au moins une facture à payer.'],
  FACTURE_NON_PAYABLE: [9041, "La facture {0} n'est plus à payer."],
  DEJA_ANNULE: [9042, 'Annulation déjà inscrite : {0}.'],
  EMPLOYE_INCONNU: [9045, "L'employé '{0}' n'existe pas ou est inactif."],
  HEURES: [9046, 'Les heures de {0} sont invalides (entre 0 et 200).'],
  PAIE_VIDE: [9047, 'La paie ne contient aucune heure.'],
  EMPLOYE_UTILISE: [9048, "Impossible de détruire l'employé {0}, il figure dans une paie."],
  CLIENT_INCONNU: [9050, "Le client '{0}' n'existe pas."],
  CLIENT_UTILISE: [9051, 'Impossible de détruire le client {0}, il possède des transactions.'],
  CLIENT_INACTIF: [9052, 'Le client {0} est inactif.'],
  ENCAISSEMENT_TROP: [9053, 'Le montant appliqué ({0}) dépasse le solde de la facture {1} ({2}).'],
  ENCAISSEMENT_VIDE: [9054, 'Le montant encaissé doit être supérieur à zéro.'],
  ENCAISSEMENT_REPARTI: [9055, 'Le total appliqué ({0}) dépasse le montant encaissé ({1}).'],
  FACTURE_ENCAISSEE: [9056, "Impossible d'annuler la facture {0}, un encaissement y est appliqué."],
  INTROUVABLE: [9060, "L'enregistrement demandé est introuvable."],
  RELEVE_FORMAT: [9061, 'Relevé illisible à la ligne {0}. Colonnes attendues : Date;Description;Retrait;Dépôt;Solde.'],
  RELEVE_SOLDE: [9062, 'Le solde de la ligne {0} ({1}) ne suit pas les mouvements ({2}). Le relevé est incomplet ou modifié.'],
  RELEVE_PERIODE: [9063, 'Un relevé couvre un seul mois.'],
  RELEVE_SUITE: [9064, 'Ce relevé ne suit pas celui de {0}, qui se termine à {1}.'],
  RELEVE_EN_COURS: [9065, 'Un relevé est déjà en cours de conciliation.'],
  RELEVE_AUCUN: [9066, 'Aucun relevé en cours de conciliation.'],
  RELEVE_LIGNE: [9067, 'La ligne {0} du relevé ne se prête pas à cette action.'],
  RELEVE_TRANSACTION: [9068, "La transaction {0} n'est pas en circulation : elle est déjà appariée ou ne touche pas la banque."],
  RELEVE_ECART: [9069, 'Il reste un écart de {0}. Choisissez le compte qui le reçoit.'],
  RELEVE_COMPTE: [9076, 'Le compte {0} ({1}) ne peut pas recevoir un ajustement bancaire : choisissez un revenu ou une dépense.'],
  RELEVE_ECRITURE: [9077, 'La ligne {0} a été réglée par une écriture. Renversez-la dans Transactions au GL.'],
  RELEVE_INCOMPLET: [9078, 'Conciliation incomplète : {0} ligne(s) à régler, écart de {1}.'],
  SOI_MEME: [9070, 'Vous ne pouvez pas modifier votre propre accès.'],
  CAMPAGNE_FERMEE: [9071, 'Aucune campagne ouverte.'],
  CAMPAGNE_INCOMPLETE: [9072, 'La campagne ne peut pas être fermée. {0}'],
  VERSION: [9073, 'Numéro de version invalide. Exemple : 1.3'],
  AUTRE_VERSION: [9074, "Cette exécution porte sur la version {0}, pas sur la {1}. Relancez la suite sur la bonne version."],
  VERSION_ANTERIEURE: [9075, 'La nouvelle version doit suivre la {0}.'],
  SESSION: [9401, 'Votre session est expirée.'],
  AUTRE_FENETRE: [9402, 'La compagnie active a changé dans une autre fenêtre. Rien n\'a été enregistré.'],
  DROITS: [9403, "Vous n'avez pas accès à cet écran ({0})."],
  INDISPONIBLE: [9503, "Erreur temporaire de l'application. Veuillez réessayer plus tard."],
} as const satisfies Record<string, readonly [number, string]>;

export type CleMessage = keyof typeof MESSAGES;

export function erreur(cle: CleMessage, ...valeurs: (string | number)[]): ErreurMetier {
  const [code, gabarit] = MESSAGES[cle];
  const texte = gabarit.replace(/\{(\d)\}/g, (_, i: string) => String(valeurs[Number(i)] ?? ''));
  const statut = cle === 'SESSION' ? 401 : cle === 'AUTRE_FENETRE' ? 409 : cle === 'DROITS' ? 403 : cle === 'INDISPONIBLE' ? 503 : 422;
  return new ErreurMetier(code, texte, statut);
}
