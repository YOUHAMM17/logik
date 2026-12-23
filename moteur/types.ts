/** Types partagés entre le moteur, l'interface et le serveur. Tous les montants sont en cents. */

export type Environnement = 'acceptation' | 'test';
export type Categorie = 'Banque' | 'Actif' | 'Passif' | 'Avoir' | 'Revenu' | 'Dépense';
export type GroupeTaxes = 'AUCUNE' | 'COMPLETE' | 'PARTIELLE';
export type Source = 'JG' | 'AC' | 'DE' | 'VE' | 'EN' | 'PA';
export type Role = 'admin' | 'gestionnaire' | 'commis';

export interface Compte {
  code: string;
  nom: string;
  categorie: Categorie;
  groupe: string;
  actif: boolean;
}

export interface Periode {
  annee: number;
  mois: number;
  ouverte: boolean;
}

export interface LigneGL {
  compte: string;
  description: string;
  debit: number;
  credit: number;
}

export interface TransactionGL {
  no: number;
  date: string;
  periode: string;
  source: Source;
  reference: string;
  description: string;
  lignes: LigneGL[];
  creePar: string;
  renverse?: number;
}

export interface Terme {
  code: string;
  description: string;
  jours: number;
  actif: boolean;
}

export interface Fournisseur {
  code: string;
  nom: string;
  type: string;
  langue: string;
  contact: string;
  telephone: string;
  adresse: string;
  ville: string;
  province: string;
  codePostal: string;
  courriel: string;
  terme: string;
  taxes: GroupeTaxes;
  compteAchat: string;
  modePaiement: 'CH' | 'TEF';
  noTps: string;
  noTvq: string;
  neq: string;
  actif: boolean;
}

export interface LigneFacture {
  compte: string;
  commentaire: string;
  taxable: boolean;
  montant: number;
}

export interface FactureCap {
  no: number;
  fournisseur: string;
  noFacture: string;
  date: string;
  dateDue: string;
  periode: string;
  terme: string;
  taxes: GroupeTaxes;
  commentaire: string;
  lignes: LigneFacture[];
  sousTotal: number;
  tps: number;
  tvq: number;
  total: number;
  solde: number;
  statut: 'À approuver' | 'À payer' | 'Payée' | 'Annulée';
  transaction: number;
  creePar: string;
  /** Absente si la facture est sous le seuil d'approbation. */
  approbation?: { par: string; date: string };
  motifRefus?: string;
}

export interface Decaissement {
  no: number;
  noPaiement: string;
  type: 'CH' | 'TEF';
  date: string;
  periode: string;
  fournisseur: string;
  montant: number;
  factures: { no: number; montant: number }[];
  annule: boolean;
  transaction: number;
}

export interface Client {
  code: string;
  nom: string;
  adresse: string;
  ville: string;
  province: string;
  codePostal: string;
  langue: string;
  telephone: string;
  courriel: string;
  contact: string;
  territoire: string;
  compteVente: string;
  taxes: GroupeTaxes;
  terme: string;
  actif: boolean;
  creeLe: string;
}

export interface FactureCar {
  no: number;
  client: string;
  date: string;
  dateDue: string;
  periode: string;
  terme: string;
  taxes: GroupeTaxes;
  remarque: string;
  lignes: (LigneFacture & { quantite: number; prix: number })[];
  sousTotal: number;
  tps: number;
  tvq: number;
  total: number;
  solde: number;
  statut: 'Ouverte' | 'Encaissée' | 'Annulée';
  transaction: number;
}

export interface Encaissement {
  lot: number;
  date: string;
  periode: string;
  client: string;
  montant: number;
  factures: { no: number; montant: number }[];
  annule: boolean;
  creePar: string;
  transaction: number;
}

export interface Employe {
  code: string;
  nom: string;
  poste: string;
  /** Taux horaire en cents. */
  taux: number;
  /** Heures habituelles par paie, en centièmes d'heure. */
  heures: number;
  embauche: string;
  actif: boolean;
}

export interface LignePaie {
  employe: string;
  nom: string;
  heures: number;
  supplementaires: number;
  brut: number;
  impot: number;
  rrq: number;
  rqap: number;
  ae: number;
  net: number;
}

export interface Paie {
  no: number;
  date: string;
  periode: string;
  lignes: LignePaie[];
  brut: number;
  retenues: number;
  net: number;
  chargesEmployeur: number;
  annulee: boolean;
  transaction: number;
}

export interface LigneReleve {
  no: number;
  date: string;
  description: string;
  /** Positif : dépôt. Négatif : retrait. */
  montant: number;
  /** Transactions du grand livre qui expliquent la ligne. */
  transactions: number[];
  /** Comment la ligne a été réglée ; null tant qu'elle ne l'est pas. */
  mode: 'exact' | 'manuel' | 'ecart' | 'ecriture' | null;
}
export interface Releve {
  no: number;
  periode: string;
  fin: string;
  soldeDebut: number;
  soldeFin: number;
  lignes: LigneReleve[];
  concilie: { par: string; date: string } | null;
}

export interface ChampModifie { champ: string; avant: string | null; apres: string | null }
export interface Changement { objet: string; cle: string; genre: 'création' | 'modification' | 'destruction'; champs: ChampModifie[] }
export interface EntreeAudit {
  no: number;
  /** Instant de l'action, en millisecondes. */
  quand: number;
  utilisateur: string;
  pgm: string;
  action: string;
  /** Ce que la personne a fait : création, modification, refus, annulation… */
  nature: string;
  changements: Changement[];
}

export interface DonneesCompagnie {
  nom: string;
  comptes: Compte[];
  periodes: Periode[];
  transactions: TransactionGL[];
  budgets: Record<string, number>;
  termes: Terme[];
  fournisseurs: Fournisseur[];
  facturesCap: FactureCap[];
  decaissements: Decaissement[];
  clients: Client[];
  facturesCar: FactureCar[];
  encaissements: Encaissement[];
  employes: Employe[];
  paies: Paie[];
  releves: Releve[];
  audit: EntreeAudit[];
  prochainNo: Record<'transaction' | 'factureCap' | 'decaissement' | 'cheque' | 'factureCar' | 'lot' | 'paie' | 'audit', number>;
}

export interface Utilisateur {
  code: string;
  nom: string;
  role: Role;
  /** Codes d'écran refusés à cet utilisateur (ex. « 30.20.201 »). */
  restrictions: string[];
  actif: boolean;
}

export interface Session {
  jeton: string;
  utilisateur: string;
  environnement: Environnement;
  compagnie: string;
  creeLe: number;
}

export type StatutEssai = 'réussi' | 'échoué' | 'bloqué';
export interface ResultatEssai {
  statut: StatutEssai;
  /** Toujours exact : un test automatisé n'est jamais présenté comme un essai manuel. */
  mode: 'manuel' | 'auto';
  par: string;
  date: string;
  note: string;
}
export interface FicheEssai {
  id: string;
  pgm: string;
  titre: string;
  priorite: 'P1' | 'P2';
  /** Durée estimée d'une exécution à la main. */
  minutes: number;
  preconditions: string;
  etapes: string[];
  resultat: string;
  /** Titres exacts des tests Playwright qui couvrent la fiche. Vide : essai manuel. */
  tests: string[];
}
export interface Campagne {
  id: string;
  version: string;
  ouverteLe: string;
  fermeeLe: string | null;
  attributions: Record<string, string>;
  resultats: Record<string, ResultatEssai>;
  /** Fiches nées d'un billet de soutien, propres à cette campagne. */
  fichesAjoutees: FicheEssai[];
}

export interface Etat {
  version: number;
  semeLe: string;
  environnements: Record<Environnement, Record<string, DonneesCompagnie>>;
  utilisateurs: Utilisateur[];
  campagnes: Campagne[];
  sessions: Session[];
}

/** Défauts réservés à la copie isolée du testeur IA. */
export type Defaut = 'taxe' | 'total' | 'separation' | 'periode';
export type Panne = 'session' | 'droits' | 'taxe' | 'libelle' | 'indisponible';

export interface Contexte {
  /** Date du jour au format AAAA-MM-JJ, figée pendant les tests. */
  aujourdhui: string;
  maintenant: number;
  pannes: ReadonlySet<Panne | Defaut>;
  nouveauJeton: () => string;
}
