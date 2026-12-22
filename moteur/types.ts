/** Types partagés entre le moteur, l'interface et le serveur. Tous les montants sont en cents. */

export type Environnement = 'acceptation' | 'test';
export type Categorie = 'Banque' | 'Actif' | 'Passif' | 'Avoir' | 'Revenu' | 'Dépense';
export type GroupeTaxes = 'AUCUNE' | 'COMPLETE' | 'PARTIELLE';
export type Source = 'JG' | 'AC' | 'DE' | 'VE' | 'EN';
export type Role = 'admin' | 'commis';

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
  statut: 'À payer' | 'Payée' | 'Annulée';
  transaction: number;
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
  prochainNo: Record<'transaction' | 'factureCap' | 'decaissement' | 'cheque' | 'factureCar' | 'lot', number>;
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

export interface Etat {
  version: number;
  semeLe: string;
  environnements: Record<Environnement, Record<string, DonneesCompagnie>>;
  utilisateurs: Utilisateur[];
  sessions: Session[];
}

export type Panne = 'session' | 'droits' | 'taxe' | 'libelle' | 'indisponible';

export interface Contexte {
  /** Date du jour au format AAAA-MM-JJ, figée pendant les tests. */
  aujourdhui: string;
  maintenant: number;
  pannes: ReadonlySet<Panne>;
  nouveauJeton: () => string;
}
