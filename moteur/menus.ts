/** Arborescence des menus. « ecran » absent = élément affiché mais hors du périmètre du prototype. */
export interface ElementMenu {
  libelle: string;
  pgm: string;
  /** Écran de type grille, rapport ou page dédiée. */
  ecran?: { type: 'grille' | 'rapport' | 'page'; cle: string };
}
export type ElementColonne = ElementMenu | 'filet' | { titre: string };
export interface Colonne { titre: string; elements: ElementColonne[] }
export interface Module { cle: string; id: number; libelle: string; icone: string; colonnes: Colonne[] }

const g = (pgm: string, libelle: string, cle: string): ElementMenu => ({ libelle, pgm, ecran: { type: 'grille', cle } });
const r = (pgm: string, libelle: string, cle: string): ElementMenu => ({ libelle, pgm, ecran: { type: 'rapport', cle } });
const p = (pgm: string, libelle: string, cle: string): ElementMenu => ({ libelle, pgm, ecran: { type: 'page', cle } });
const x = (pgm: string, libelle: string): ElementMenu => ({ libelle, pgm });

export const MODULES: Module[] = [
  {
    cle: 'gl', id: 3, libelle: 'Grand Livre', icone: 'grandLivre',
    colonnes: [
      { titre: 'Maintenance', elements: [
        g('10.10.101', 'Comptes du GL', 'comptes'), x('10.10.102', 'Groupe de comptes'), g('10.10.103', 'Périodes du GL', 'periodes'),
        x('10.10.104', 'Banques'), x('10.10.105', 'Modèles de transactions'), 'filet',
        g('10.10.110', 'Budgets du GL', 'budgets'), 'filet', x('10.10.120', 'Projets'), 'filet',
        x('10.10.130', 'Centres de coût'), x('10.10.140', 'Contrôle du GL'),
      ] },
      { titre: 'Transactions', elements: [
        g('10.20.201', 'Transactions au GL', 'transactions'), x('10.20.203', 'Transactions récurrentes'), 'filet',
        p('10.20.210', 'Conciliation bancaire', 'conciliation'), p('10.20.220', 'Fin de période', 'finPeriode'),
      ] },
      { titre: 'Rapports', elements: [
        r('10.30.301', 'Plan comptable', 'planComptable'), r('10.30.302', 'Journal GL', 'journalGL'), r('10.30.303', 'Bilan', 'bilan'),
        r('10.30.304', 'État des résultats', 'etatResultats'), r('10.30.305', 'Balance de vérification', 'balance'),
        r('10.30.306', 'Analyse des comptes', 'analyseComptes'), x('10.30.307', 'Analyse des centres de coût'),
        x('10.30.308', 'Rapport (TPS/TVH) - TVQ'),
      ] },
      { titre: 'Utilitaires', elements: [
        x('10.50.501', 'Configuration - Groupes de taxes'), x('10.50.502', 'Recherche'), x('10.50.503', "Solde d'ouverture"), 'filet',
        x('10.50.510', "Régularisations de fin d'année"), r('10.50.511', 'Vérification des auxiliaires', 'auxiliaires'),
      ] },
    ],
  },
  {
    cle: 'car', id: 4, libelle: 'Comptes à recevoir', icone: 'recevoir',
    colonnes: [
      { titre: 'Maintenance', elements: [
        g('20.10.101', 'Clients', 'clients'), x('20.10.105', 'Recherche de contacts'), 'filet', x('20.10.104', 'Modèles de facturation'), 'filet',
        x('20.10.106', 'Contrôle des comptes à recevoir'), g('20.10.107', 'Termes de paiement', 'termes'),
        { titre: 'PILOTAGE' }, x('20.10.161', 'Territoires'), x('20.10.162', 'Méthodes de paiement'),
      ] },
      { titre: 'Transactions', elements: [
        g('20.20.201', 'Facturation', 'facturesCar'), g('20.20.202', 'Encaissements', 'encaissements'), x('20.20.203', 'Ajustements'), 'filet',
        x('20.20.210', 'Paiements directs TEF (Clients)'), x('20.20.211', 'Impression de factures'), 'filet', x('20.20.220', 'Fin de période'),
      ] },
      { titre: 'Rapports', elements: [
        r('20.30.301', 'Journal des ventes', 'journalVentes'), r('20.30.302', 'Journal des encaissements', 'journalEncaissements'), r('20.30.303', 'États de compte', 'etatsCompte'),
        r('20.30.304', 'Âge des comptes à recevoir', 'ageRecevoir'), r('20.30.305', 'Historique des clients', 'historiqueClients'), r('20.30.306', 'Liste des clients', 'listeClients'),
      ] },
      { titre: 'Utilitaires', elements: [
        x('20.50.501', 'Copies de factures'), x('20.50.502', "Calcul des frais d'intérêts"), 'filet', x('20.50.510', 'Gabarits de factures récurrentes'),
      ] },
    ],
  },
  {
    cle: 'cap', id: 5, libelle: 'Comptes à payer', icone: 'payer',
    colonnes: [
      { titre: 'Maintenance', elements: [
        g('30.10.101', 'Fournisseurs', 'fournisseurs'), x('30.10.105', 'Recherche de contacts'), 'filet', x('30.10.103', 'Contrôle des comptes à payer'),
        x('30.10.104', 'Contrôle des chèques imprimés'), 'filet', x('30.10.106', 'Modèles de factures de dépenses'), 'filet',
        g('30.10.108', 'Termes de paiement', 'termes'), x('30.10.181', 'Type de fournisseur'),
      ] },
      { titre: 'Transactions', elements: [
        g('30.20.201', 'Factures', 'facturesCap'), p('30.20.202', 'Approbation des factures', 'approbations'), p('30.20.203', 'Paiements en lot', 'paiementsLot'),
        x('30.20.204', 'Paiements préautorisés TEF (Fournisseurs)'), g('30.20.205', 'Décaissements', 'decaissements'), 'filet',
        x('30.20.210', 'Impression de chèques'), x('30.20.211', 'Ajustements'), 'filet', x('30.20.220', 'Fin de période'),
      ] },
      { titre: 'Rapports', elements: [
        r('30.30.301', 'Journal des achats', 'journalAchats'), r('30.30.302', 'Journal des décaissements', 'journalDecaissements'), r('30.30.303', 'Âge des comptes à payer', 'agePayer'),
        r('30.30.304', 'Historique des fournisseurs', 'historiqueFournisseurs'), x('30.30.305', 'Historique des chèques'), x('30.30.306', 'Liste des fournisseurs'),
      ] },
      { titre: 'Utilitaires', elements: [
        x('30.50.501', 'Approuver TEF'), 'filet', x('30.50.502', 'Paiement suspendu'), x('30.50.503', 'Annulation de chèques'), 'filet',
        x('30.50.510', 'Création des factures récurrentes'),
      ] },
    ],
  },
  {
    cle: 'paie', id: 6, libelle: 'Paie', icone: 'paie',
    colonnes: [
      { titre: 'Maintenance', elements: [g('50.10.101', 'Employés', 'employes'), x('50.10.102', 'Échelles'), 'filet', x('50.10.110', 'Contrôle de la paie')] },
      { titre: 'Transactions', elements: [p('50.20.201', 'Traitement de la paie', 'traitementPaie'), g('50.20.202', 'Paies', 'paies'), 'filet', x('50.20.210', 'Mouvements')] },
      { titre: 'Rapports', elements: [r('50.30.301', 'Journal des salaires', 'journalSalaires'), x('50.30.303', 'Journal de remises')] },
      { titre: 'Utilitaires', elements: [x('50.50.501', "Relevés d'emploi"), x('50.50.502', "Feuillets de fin d'année")] },
    ],
  },
  { cle: 'rh', id: 7, libelle: 'RH', icone: 'rh', colonnes: [] },
  { cle: 'transfert', id: 8, libelle: 'Transfert', icone: 'transfert', colonnes: [] },
  {
    cle: 'systeme', id: 9, libelle: 'Gestion de système', icone: 'systeme',
    colonnes: [
      { titre: 'Maintenance', elements: [
        x('80.10.101', 'Compagnie'), g('80.10.162', 'Utilisateurs', 'utilisateurs'), x('80.10.163', "Autorisation d'accès aux menus"), 'filet',
        x('80.10.187', 'Configuration'), x('80.10.189', 'Préférences'),
      ] },
      { titre: 'Transactions', elements: [x('80.20.201', 'MAJ des périodes'), x('80.20.282', 'Copie inter compagnie')] },
      { titre: 'Rapports', elements: [g('80.30.370', "Piste d'audit", 'audit'), x('80.30.361', 'Accès aux usagers')] },
      { titre: 'Utilitaires', elements: [p('80.50.501', 'Réinitialiser les données', 'reinitialiser')] },
    ],
  },
  {
    cle: 'ia', id: 20, libelle: 'Logik IA', icone: 'ia',
    colonnes: [
      { titre: 'Assistants', elements: [
        p('90.10.103', 'Questions à Logik', 'questions'), p('90.10.101', 'Saisie assistée de facture', 'saisieIA'), p('90.10.102', "Comparaison d'environnements", 'comparaison'), p('90.10.104', 'Billets de soutien', 'billets'),
      ] },
      { titre: 'Qualité', elements: [
        p('90.20.203', 'Tour de roue', 'campagne'), p('90.20.201', 'Centre QA', 'centreQA'), p('90.20.202', 'Générateur de tests', 'generateur'), p('90.20.204', 'Testeur IA', 'testeur'),
      ] },
      { titre: 'Coulisses', elements: [
        p('90.30.303', 'Visites guidées', 'visites'), p('90.30.301', 'Comment Logik a été construit', 'methode'), p('90.30.302', 'Journal des appels IA', 'journalIA'), p('90.30.304', "Banc d'essai des modèles", 'banc'),
      ] },
    ],
  },
];

export function elementsDe(module: Module): ElementMenu[] {
  return module.colonnes.flatMap((c) => c.elements).filter((e): e is ElementMenu => typeof e === 'object' && 'pgm' in e);
}

export function trouverEcran(pgm: string): { module: Module; element: ElementMenu } | null {
  for (const module of MODULES) {
    const element = elementsDe(module).find((e) => e.pgm === pgm);
    if (element) return { module, element };
  }
  return null;
}

/** Code de l'écran qui correspond à une adresse, par exemple « /grille/clients ». */
export function pgmDe(chemin: string): string | null {
  const [, type, cle] = chemin.split('/');
  return MODULES.flatMap(elementsDe).find((e) => e.ecran?.type === type && e.ecran?.cle === cle)?.pgm ?? null;
}
