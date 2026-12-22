import type { DonneesCompagnie, Etat, FactureCap, FactureCar, Role } from './types.ts';
import { erreur } from './erreurs.ts';
import { joursEntre } from './dates.ts';
import { formater } from './montants.ts';
import { trouverEcran } from './menus.ts';
import { CONSERVES } from './audit.ts';

export type TypeColonne = 'texte' | 'montant' | 'date' | 'nombre' | 'icone';
export interface ColonneGrille { cle: string; titre: string; type: TypeColonne; largeur: number }
export type Cellule = string | number;
export interface LigneGrille { cle: string; valeurs: Record<string, Cellule>; alerte?: boolean }
export type Operateur = 'CONTIENT' | '=' | 'DIFFÉRENT DE' | 'COMMENCE PAR' | '>=' | '<=';
export const OPERATEURS: Operateur[] = ['CONTIENT', '=', 'DIFFÉRENT DE', 'COMMENCE PAR', '>=', '<='];
export interface Filtre { champ: string; operateur: Operateur; valeur: string }

interface DefinitionGrille {
  titre: string;
  pgm: string;
  colonnes: ColonneGrille[];
  tri: [string, 'asc' | 'desc'];
  filtre: string;
  /** Présence des boutons radio Actif / Inactif / Tous. */
  statut?: boolean;
  /** Fiche ouverte au double-clic ; absente si la grille est en lecture seule. */
  fiche?: string;
  creation?: boolean;
  suppression?: 'detruire' | 'annuler';
  /** Rappel affiché au bas de la grille. */
  note?: string;
  lignes: (d: DonneesCompagnie, etat: Etat, aujourdhui: string) => (LigneGrille & { actif?: boolean })[];
}

const c = (cle: string, titre: string, type: TypeColonne = 'texte', largeur = 140): ColonneGrille => ({ cle, titre, type, largeur });
export const ROLES: Record<Role, string> = { admin: 'Administrateur', gestionnaire: 'Gestionnaire', commis: 'Commis' };
export const horodater = (ms: number) => new Date(ms).toLocaleString('fr-CA', { dateStyle: 'short', timeStyle: 'medium' });
const oui = (b: boolean) => (b ? 'Oui' : '');
const nomFournisseur = (d: DonneesCompagnie, code: string) => d.fournisseurs.find((f) => f.code === code)?.nom ?? code;
const nomClient = (d: DonneesCompagnie, code: string) => d.clients.find((f) => f.code === code)?.nom ?? code;
const enRetard = (f: FactureCap | FactureCar, jour: string) => f.solde > 0 && joursEntre(f.dateDue, jour) > 30;

export const GRILLES: Record<string, DefinitionGrille> = {
  comptes: {
    titre: 'Comptes du GL', pgm: '10.10.101', tri: ['code', 'asc'], filtre: 'code', statut: true, fiche: 'compte', creation: true, suppression: 'detruire',
    colonnes: [c('code', 'Code GL', 'texte', 120), c('nom', 'Nom', 'texte', 380), c('categorie', 'Catégorie du GL', 'texte', 160), c('groupe', 'Groupe de comptes', 'texte', 240)],
    lignes: (d) => d.comptes.map((x) => ({ cle: x.code, actif: x.actif, valeurs: { code: x.code, nom: x.nom, categorie: x.categorie, groupe: x.groupe } })),
  },
  periodes: {
    titre: 'Périodes du GL', pgm: '10.10.103', tri: ['periode', 'desc'], filtre: 'periode', fiche: 'periode',
    colonnes: [c('periode', 'Année-Période'), c('annee', 'Année', 'nombre', 100), c('mois', 'Période', 'nombre', 100), c('statut', 'Statut', 'texte', 160)],
    lignes: (d) => d.periodes.map((x) => {
      const periode = `${x.annee}-${String(x.mois).padStart(2, '0')}`;
      return { cle: periode, valeurs: { periode, annee: x.annee, mois: x.mois, statut: x.ouverte ? 'Ouverte' : 'Fermée' } };
    }),
  },
  budgets: {
    titre: 'Budgets du GL', pgm: '10.10.110', tri: ['code', 'asc'], filtre: 'nom', fiche: 'budget',
    colonnes: [c('code', 'Code GL', 'texte', 120), c('nom', 'Nom', 'texte', 380), c('budget', 'Budget ($)', 'montant', 160)],
    lignes: (d) => d.comptes.filter((x) => x.categorie === 'Revenu' || x.categorie === 'Dépense')
      .map((x) => ({ cle: x.code, valeurs: { code: x.code, nom: x.nom, budget: d.budgets[x.code] ?? 0 } })),
  },
  transactions: {
    titre: 'Transactions au GL', pgm: '10.20.201', tri: ['no', 'desc'], filtre: 'description', fiche: 'transaction', creation: true, suppression: 'annuler',
    colonnes: [c('no', '# Trans.', 'nombre', 90), c('date', 'Date', 'date', 110), c('periode', 'Année-Période', 'texte', 120), c('source', 'Source', 'texte', 80),
      c('reference', 'Référence', 'texte', 130), c('description', 'Description', 'texte', 360), c('montant', 'Montant', 'montant', 130), c('creePar', 'Code utilisateur', 'texte', 130)],
    lignes: (d) => d.transactions.map((t) => ({ cle: String(t.no), valeurs: {
      no: t.no, date: t.date, periode: t.periode, source: t.source, reference: t.reference, description: t.description,
      montant: t.lignes.reduce((s, l) => s + l.debit, 0), creePar: t.creePar,
    } })),
  },
  termes: {
    titre: 'Termes de paiement', pgm: '30.10.108', tri: ['code', 'asc'], filtre: 'description', statut: true,
    colonnes: [c('code', 'Code', 'texte', 120), c('description', 'Description', 'texte', 300), c('jours', 'Jours', 'nombre', 100)],
    lignes: (d) => d.termes.map((x) => ({ cle: x.code, actif: x.actif, valeurs: { code: x.code, description: x.description, jours: x.jours } })),
  },
  fournisseurs: {
    titre: 'Fournisseurs', pgm: '30.10.101', tri: ['code', 'asc'], filtre: 'nom', statut: true, fiche: 'fournisseur', creation: true, suppression: 'detruire',
    colonnes: [c('code', '# Fourn.', 'texte', 110), c('nom', 'Nom', 'texte', 270), c('adresse', 'Adresse 1', 'texte', 200), c('ville', 'Ville', 'texte', 140),
      c('telephone', 'Téléphone', 'texte', 130), c('contact', 'Contact', 'texte', 150), c('mode', 'Mode de paiement', 'texte', 130), c('type', 'Type de fournisseur', 'texte', 150)],
    lignes: (d) => d.fournisseurs.map((x) => ({ cle: x.code, actif: x.actif, valeurs: {
      code: x.code, nom: x.nom, adresse: x.adresse, ville: x.ville, telephone: x.telephone, contact: x.contact, mode: x.modePaiement, type: x.type,
    } })),
  },
  facturesCap: {
    titre: 'Factures', pgm: '30.20.201', tri: ['date', 'desc'], filtre: 'noFacture', fiche: 'factureCap', creation: true, suppression: 'annuler',
    colonnes: [c('date', 'Date', 'date', 105), c('periode', 'Année-Période', 'texte', 115), c('no', 'No Transaction', 'nombre', 110), c('nom', 'Nom', 'texte', 240),
      c('fournisseur', 'No fournisseur', 'texte', 120), c('noFacture', 'No facture', 'texte', 130), c('dateDue', 'Date due', 'date', 105),
      c('total', 'Montant total', 'montant', 125), c('solde', 'Solde', 'montant', 115), c('statut', 'Statut', 'texte', 100)],
    lignes: (d, _e, jour) => d.facturesCap.map((x) => ({ cle: String(x.no), alerte: enRetard(x, jour), valeurs: {
      date: x.date, periode: x.periode, no: x.no, nom: nomFournisseur(d, x.fournisseur), fournisseur: x.fournisseur, noFacture: x.noFacture,
      dateDue: x.dateDue, total: x.total, solde: x.solde, statut: x.statut,
    } })),
  },
  decaissements: {
    titre: 'Décaissements', pgm: '30.20.205', tri: ['no', 'desc'], filtre: 'nom', fiche: 'decaissement', suppression: 'annuler',
    colonnes: [c('no', '# Trans.', 'nombre', 90), c('type', 'Type', 'texte', 70), c('noPaiement', '# Pmt', 'texte', 100), c('date', 'Date paiement', 'date', 120),
      c('periode', 'Année-Période', 'texte', 120), c('nom', 'Nom', 'texte', 300), c('montant', 'Montant', 'montant', 130), c('annule', 'Annulé', 'texte', 80)],
    lignes: (d) => d.decaissements.map((x) => ({ cle: String(x.no), valeurs: {
      no: x.no, type: x.type, noPaiement: x.noPaiement, date: x.date, periode: x.periode, nom: nomFournisseur(d, x.fournisseur), montant: x.montant, annule: oui(x.annule),
    } })),
  },
  clients: {
    titre: 'Clients', pgm: '20.10.101', tri: ['code', 'asc'], filtre: 'nom', statut: true, fiche: 'client', creation: true, suppression: 'detruire',
    colonnes: [c('code', 'No client', 'texte', 110), c('nom', 'Nom', 'texte', 280), c('adresse', 'Adresse 1', 'texte', 220), c('ville', 'Ville', 'texte', 150),
      c('telephone', 'Tél 1 Numéro', 'texte', 140), c('contact', 'Contact', 'texte', 180)],
    lignes: (d) => d.clients.map((x) => ({ cle: x.code, actif: x.actif, valeurs: {
      code: x.code, nom: x.nom, adresse: x.adresse, ville: x.ville, telephone: x.telephone, contact: x.contact,
    } })),
  },
  facturesCar: {
    titre: 'Facturation', pgm: '20.20.201', tri: ['no', 'desc'], filtre: 'nom', fiche: 'factureCar', creation: true, suppression: 'annuler',
    colonnes: [c('no', 'No facture', 'nombre', 100), c('date', 'Date', 'date', 110), c('periode', 'Année-Période', 'texte', 120), c('client', 'No client', 'texte', 110),
      c('nom', 'Nom', 'texte', 270), c('dateDue', 'Date due', 'date', 110), c('total', 'Total', 'montant', 125), c('solde', 'Solde', 'montant', 125), c('statut', 'Statut', 'texte', 100)],
    lignes: (d, _e, jour) => d.facturesCar.map((x) => ({ cle: String(x.no), alerte: enRetard(x, jour), valeurs: {
      no: x.no, date: x.date, periode: x.periode, client: x.client, nom: nomClient(d, x.client), dateDue: x.dateDue, total: x.total, solde: x.solde, statut: x.statut,
    } })),
  },
  encaissements: {
    titre: 'Encaissements', pgm: '20.20.202', tri: ['lot', 'desc'], filtre: 'nom', fiche: 'encaissement', creation: true, suppression: 'annuler',
    colonnes: [c('lot', 'Lot', 'nombre', 80), c('date', 'Date', 'date', 110), c('periode', 'Année-Période', 'texte', 120), c('nom', 'Client', 'texte', 270),
      c('montant', 'Montant', 'montant', 130), c('distribue', 'Distribué', 'texte', 100), c('annule', 'Annulé', 'texte', 90), c('creePar', 'Créé par', 'texte', 130)],
    lignes: (d) => d.encaissements.map((x) => {
      const distribue = x.factures.reduce((s, f) => s + f.montant, 0) === x.montant;
      return { cle: String(x.lot), alerte: !distribue && !x.annule, valeurs: {
        lot: x.lot, date: x.date, periode: x.periode, nom: nomClient(d, x.client), montant: x.montant, distribue: distribue ? 'Oui' : 'Non', annule: oui(x.annule), creePar: x.creePar,
      } };
    }),
  },
  employes: {
    titre: 'Employés', pgm: '50.10.101', tri: ['code', 'asc'], filtre: 'nom', statut: true, fiche: 'employe', creation: true, suppression: 'detruire',
    colonnes: [c('code', 'No employé', 'texte', 110), c('nom', 'Nom', 'texte', 260), c('poste', 'Poste', 'texte', 240), c('taux', 'Taux horaire', 'montant', 120), c('embauche', "Date d'embauche", 'date', 140)],
    lignes: (d) => d.employes.map((x) => ({ cle: x.code, actif: x.actif, valeurs: { code: x.code, nom: x.nom, poste: x.poste, taux: x.taux, embauche: x.embauche } })),
  },
  paies: {
    titre: 'Paies', pgm: '50.20.202', tri: ['no', 'desc'], filtre: 'periode', fiche: 'paie', suppression: 'annuler',
    colonnes: [c('no', 'No paie', 'nombre', 90), c('date', 'Date', 'date', 110), c('periode', 'Année-Période', 'texte', 120), c('employes', 'Employés', 'nombre', 100),
      c('brut', 'Brut', 'montant', 130), c('retenues', 'Retenues', 'montant', 130), c('net', 'Net', 'montant', 130), c('annulee', 'Annulé', 'texte', 90)],
    lignes: (d) => d.paies.map((x) => ({ cle: String(x.no), valeurs: { no: x.no, date: x.date, periode: x.periode, employes: x.lignes.length, brut: x.brut, retenues: x.retenues, net: x.net, annulee: oui(x.annulee) } })),
  },
  audit: {
    titre: "Piste d'audit", pgm: '80.30.370', tri: ['no', 'desc'], filtre: 'objets', fiche: 'audit', note: `Les ${CONSERVES} dernières actions sont conservées`,
    colonnes: [c('no', '#', 'nombre', 70), c('quand', 'Date et heure', 'texte', 160), c('utilisateur', 'Utilisateur', 'texte', 120), c('ecran', 'Écran', 'texte', 220), c('genre', 'Nature', 'texte', 120), c('objets', 'Enregistrements touchés', 'texte', 420)],
    lignes: (d) => d.audit.map((x) => ({ cle: String(x.no), valeurs: {
      no: x.no, quand: horodater(x.quand), utilisateur: x.utilisateur, ecran: trouverEcran(x.pgm)?.element.libelle ?? x.pgm,
      genre: x.nature, objets: x.changements.map((k) => `${k.objet} ${k.cle}`).join(', '),
    } })),
  },
  utilisateurs: {
    titre: 'Utilisateurs', pgm: '80.10.162', tri: ['code', 'asc'], filtre: 'nom', statut: true, fiche: 'utilisateur',
    colonnes: [c('code', 'Code utilisateur', 'texte', 140), c('nom', 'Nom', 'texte', 280), c('role', 'Profil', 'texte', 160), c('restrictions', 'Écrans restreints', 'nombre', 140)],
    lignes: (_d, e) => e.utilisateurs.map((x) => ({ cle: x.code, actif: x.actif, valeurs: {
      code: x.code, nom: x.nom, role: ROLES[x.role], restrictions: x.restrictions.length,
    } })),
  },
};

export interface DemandeGrille {
  grille: string;
  tri?: { champ: string; sens: 'asc' | 'desc' };
  filtres?: Filtre[];
  statut?: 'actif' | 'inactif' | 'tous';
}

const normaliser = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function correspond(valeur: Cellule, type: TypeColonne, f: Filtre): boolean {
  const cherche = f.valeur.trim();
  if (!cherche) return true;
  if (f.operateur === 'DIFFÉRENT DE') return !correspond(valeur, type, { ...f, operateur: '=' });
  if (type === 'montant' || type === 'nombre') {
    const nombre = Number(cherche.replace(/[\s\u00a0]/g, '').replace(',', '.'));
    const reel = type === 'montant' ? Number(valeur) / 100 : Number(valeur);
    if (f.operateur === '>=') return reel >= nombre;
    if (f.operateur === '<=') return reel <= nombre;
    if (f.operateur === '=') return reel === nombre;
    // « Contient » et « commence par » portent sur le montant tel qu'il est affiché.
    const serre = (t: string) => t.replace(/[\s\u00a0]/g, '').replace('.', ',');
    const affiche = serre(type === 'montant' ? formater(Number(valeur)) : String(valeur));
    return f.operateur === 'COMMENCE PAR' ? affiche.startsWith(serre(cherche)) : affiche.includes(serre(cherche));
  }
  const a = normaliser(String(valeur));
  const b = normaliser(cherche);
  switch (f.operateur) {
    case '=': return a === b;
    case 'COMMENCE PAR': return a.startsWith(b);
    case '>=': return a >= b;
    case '<=': return a <= b;
    default: return a.includes(b);
  }
}

export function lireGrille(d: DonneesCompagnie, etat: Etat, aujourdhui: string, p: DemandeGrille) {
  const def = GRILLES[p.grille];
  if (!def) throw erreur('INTROUVABLE');
  const types = new Map(def.colonnes.map((x) => [x.cle, x.type]));
  const statut = def.statut ? (p.statut ?? 'actif') : 'tous';
  const tri = p.tri && types.has(p.tri.champ) ? p.tri : { champ: def.tri[0], sens: def.tri[1] };
  const filtres = (p.filtres ?? []).filter((f) => types.has(f.champ));
  const lignes = def.lignes(d, etat, aujourdhui)
    .filter((l) => statut === 'tous' || (l.actif ?? true) === (statut === 'actif'))
    .filter((l) => filtres.every((f) => correspond(l.valeurs[f.champ]!, types.get(f.champ)!, f)))
    .map(({ cle, valeurs, alerte }): LigneGrille => ({ cle, valeurs, ...(alerte ? { alerte } : {}) }));
  const facteur = tri.sens === 'asc' ? 1 : -1;
  const comparer = new Intl.Collator('fr-CA', { numeric: true }).compare;
  lignes.sort((a, b) => {
    const [x, y] = [a.valeurs[tri.champ]!, b.valeurs[tri.champ]!];
    const ordre = typeof x === 'number' && typeof y === 'number' ? x - y : comparer(String(x), String(y));
    return (ordre || comparer(a.cle, b.cle)) * facteur;
  });
  return {
    titre: def.titre, pgm: def.pgm, colonnes: def.colonnes, tri, filtreDefaut: def.filtre, avecStatut: def.statut ?? false,
    fiche: def.fiche ?? null, creation: def.creation ?? false, suppression: def.suppression ?? null, note: def.note ?? null, lignes,
  };
}
