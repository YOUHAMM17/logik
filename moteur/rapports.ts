import type { DonneesCompagnie, FactureCap, FactureCar } from './types.ts';
import { erreur } from './erreurs.ts';
import { joursEntre, libellePeriode } from './dates.ts';
import { CONTROLE, estDebiteur } from './ecritures.ts';
import { compter } from './texte.ts';
import { nonDistribues, verifierAuxiliaires } from './periode.ts';

export interface Criteres {
  dePeriode: string;
  aPeriode: string;
  duCompte?: string;
  auCompte?: string;
  /** Inclure les comptes dont toutes les valeurs sont à zéro. */
  zeros?: boolean;
}

export interface ColonneRapport { titre: string; type: 'texte' | 'montant' | 'pourcent' | 'date' }
export interface LigneRapport { genre: 'section' | 'ligne' | 'total'; valeurs: (string | number | null)[] }
export interface Rapport {
  cle: string;
  titre: string;
  compagnie: string;
  sousTitre: string;
  genereLe: string;
  colonnes: ColonneRapport[];
  lignes: LigneRapport[];
}

export interface SoldeCompte { code: string; nom: string; categorie: string; ouverture: number; debit: number; credit: number; fin: number }

const dansPlage = (code: string, c: Criteres) => (!c.duCompte || code >= c.duCompte) && (!c.auCompte || code <= c.auCompte);

export function validerCriteres(c: Criteres): void {
  const forme = /^\d{4}-(0[1-9]|1[0-2])$/;
  if (!forme.test(c.dePeriode)) throw erreur('DATE', 'De la période');
  if (!forme.test(c.aPeriode) || c.aPeriode < c.dePeriode) throw erreur('DATE', 'À la période');
}

/** Ces rapports séparent l'exercice courant des précédents : une plage à cheval n'aurait pas de sens. */
const UN_SEUL_EXERCICE = ['balance', 'etatResultats', 'bilan', 'analyseComptes'];

export function validerPourRapport(cle: string, c: Criteres): void {
  validerCriteres(c);
  if (UN_SEUL_EXERCICE.includes(cle) && c.dePeriode.slice(0, 4) !== c.aPeriode.slice(0, 4)) throw erreur('EXERCICE');
}

/**
 * Soldes par compte. Les revenus et dépenses repartent à zéro à chaque exercice ;
 * le résultat des exercices précédents est reporté à l'avoir, ce qui garde la balance équilibrée.
 */
export function calculerSoldes(d: DonneesCompagnie, c: Criteres): SoldeCompte[] {
  validerCriteres(c);
  const debutExercice = `${c.dePeriode.slice(0, 4)}-01`;
  const soldes = new Map(d.comptes.map((x) => [x.code, { code: x.code, nom: x.nom, categorie: x.categorie as string, ouverture: 0, debit: 0, credit: 0, fin: 0 }]));
  const avoir = soldes.get(CONTROLE.avoir)!;
  for (const t of d.transactions) {
    if (t.periode > c.aPeriode) continue;
    for (const l of t.lignes) {
      const s = soldes.get(l.compte)!;
      if (t.periode >= c.dePeriode) {
        s.debit += l.debit;
        s.credit += l.credit;
      } else {
        const resultatAnterieur = (s.categorie === 'Revenu' || s.categorie === 'Dépense') && t.periode < debutExercice;
        (resultatAnterieur ? avoir : s).ouverture += l.debit - l.credit;
      }
    }
  }
  return [...soldes.values()]
    .map((s) => ({ ...s, fin: s.ouverture + s.debit - s.credit }))
    .filter((s) => dansPlage(s.code, c))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export interface LigneResultat { code: string; nom: string; categorie: string; budget: number; cumulatif: number; disponible: number; utilise: number | null }

export function calculerResultats(d: DonneesCompagnie, c: Criteres): LigneResultat[] {
  return calculerSoldes(d, c)
    .filter((s) => s.categorie === 'Revenu' || s.categorie === 'Dépense')
    .map((s) => {
      const cumulatif = estDebiteur(s.categorie) ? s.debit - s.credit : s.credit - s.debit;
      const budget = d.budgets[s.code] ?? 0;
      return { code: s.code, nom: s.nom, categorie: s.categorie, budget, cumulatif, disponible: budget - cumulatif, utilise: pourcent(cumulatif, budget) };
    });
}

/** Pourcentage en centièmes (« 12,34 % » = 1234), null si le budget est nul. */
function pourcent(partie: number, tout: number): number | null {
  return tout === 0 ? null : Math.round((partie * 10_000) / tout);
}

const somme = <T>(liste: T[], f: (x: T) => number) => liste.reduce((s, x) => s + f(x), 0);
const T = (titre: string): ColonneRapport => ({ titre, type: 'texte' });
const M = (titre: string): ColonneRapport => ({ titre, type: 'montant' });

type Producteur = (d: DonneesCompagnie, c: Criteres, aujourdhui: string) => Pick<Rapport, 'titre' | 'colonnes' | 'lignes'>;

interface Mouvement { date: string; tiers: string; numero: string; sousTotal: number; tps: number; tvq: number; total: number }

/**
 * Journal auxiliaire : une facture annulée reste dans son mois, et son annulation paraît
 * en négatif dans le mois où elle a été faite. Le total concorde ainsi avec le grand livre.
 */
function journal(d: DonneesCompagnie, c: Criteres, factures: { f: FactureCap | FactureCar; tiers: string; numero: string }[]): LigneRapport[] {
  const dans = (periode: string) => periode >= c.dePeriode && periode <= c.aPeriode;
  const annulations = new Map(d.transactions.filter((t) => t.renverse !== undefined).map((t) => [t.renverse!, t]));
  const mouvements: Mouvement[] = [];
  for (const { f, tiers, numero } of factures) {
    if (dans(f.periode)) mouvements.push({ date: f.date, tiers, numero, sousTotal: f.sousTotal, tps: f.tps, tvq: f.tvq, total: f.total });
    const annulation = f.statut === 'Annulée' ? annulations.get(f.transaction) : undefined;
    if (annulation && dans(annulation.periode)) {
      mouvements.push({ date: annulation.date, tiers, numero: `${numero} (annulation)`, sousTotal: -f.sousTotal, tps: -f.tps, tvq: -f.tvq, total: -f.total });
    }
  }
  mouvements.sort((a, b) => a.date.localeCompare(b.date) || a.numero.localeCompare(b.numero));
  return [
    ...mouvements.map((m): LigneRapport => ({ genre: 'ligne', valeurs: [m.date, m.tiers, m.numero, m.sousTotal, m.tps, m.tvq, m.total] })),
    { genre: 'total', valeurs: ['', '', 'TOTAL', somme(mouvements, (m) => m.sousTotal), somme(mouvements, (m) => m.tps), somme(mouvements, (m) => m.tvq), somme(mouvements, (m) => m.total)] },
  ];
}

function age(factures: (FactureCap | FactureCar)[], tiers: (f: FactureCap | FactureCar) => string, noms: Map<string, string>, jour: string, nonDistribue = new Map<string, number>()): LigneRapport[] {
  const lignes: LigneRapport[] = [];
  const totaux = [0, 0, 0, 0, 0];
  const groupes = Map.groupBy(factures.filter((f) => f.solde !== 0), tiers);
  for (const code of [...groupes.keys()].sort()) {
    const tranches = [0, 0, 0, 0, 0];
    for (const f of groupes.get(code)!) {
      const retard = joursEntre(f.dateDue, jour);
      const i = retard <= 0 ? 0 : retard <= 30 ? 1 : retard <= 60 ? 2 : 3;
      tranches[i]! += f.solde;
      tranches[4]! += f.solde;
    }
    tranches.forEach((v, i) => { totaux[i]! += v; });
    lignes.push({ genre: 'ligne', valeurs: [code, noms.get(code) ?? code, ...tranches] });
  }
  // Argent reçu mais pas encore appliqué à une facture : il réduit déjà le compte de contrôle.
  for (const [code, montant] of nonDistribue) {
    totaux[0]! -= montant;
    totaux[4]! -= montant;
    lignes.push({ genre: 'ligne', valeurs: [code, `${noms.get(code) ?? code} - encaissement non distribué`, -montant, 0, 0, 0, -montant] });
  }
  lignes.push({ genre: 'total', valeurs: ['', 'TOTAL', ...totaux] });
  return lignes;
}
const COLONNES_AGE = (code: string) => [T(code), T('Nom'), M('Courant'), M('1 à 30 jours'), M('31 à 60 jours'), M('61 jours et plus'), M('Total')];

const PRODUCTEURS: Record<string, Producteur> = {
  planComptable: (d, c) => ({
    titre: 'Plan comptable',
    colonnes: [T('Code GL'), T('Nom'), T('Catégorie'), T('Groupe'), T('Statut')],
    lignes: d.comptes.filter((x) => dansPlage(x.code, c)).sort((a, b) => a.code.localeCompare(b.code))
      .map((x) => ({ genre: 'ligne', valeurs: [x.code, x.nom, x.categorie, x.groupe, x.actif ? 'Actif' : 'Inactif'] })),
  }),

  balance: (d, c) => {
    const soldes = calculerSoldes(d, c).filter((s) => c.zeros || s.ouverture || s.debit || s.credit || s.fin);
    return {
      titre: 'Balance de vérification',
      colonnes: [T('Code GL'), T('Description'), M("Solde d'ouverture"), M('Débit'), M('Crédit'), M('Solde de fin')],
      lignes: [
        ...soldes.map((s): LigneRapport => ({ genre: 'ligne', valeurs: [s.code, s.nom, s.ouverture, s.debit, s.credit, s.fin] })),
        { genre: 'total', valeurs: ['', 'TOTAL', somme(soldes, (s) => s.ouverture), somme(soldes, (s) => s.debit), somme(soldes, (s) => s.credit), somme(soldes, (s) => s.fin)] },
      ],
    };
  },

  etatResultats: (d, c) => {
    const tout = calculerResultats(d, c).filter((l) => c.zeros || l.budget || l.cumulatif);
    const bloc = (categorie: string, titre: string) => {
      const lignes = tout.filter((l) => l.categorie === categorie);
      const budget = somme(lignes, (l) => l.budget);
      const cumulatif = somme(lignes, (l) => l.cumulatif);
      return {
        budget, cumulatif,
        rendu: [
          { genre: 'section', valeurs: ['', titre.toUpperCase()] },
          ...lignes.map((l) => ({ genre: 'ligne', valeurs: [l.code, l.nom, l.budget, l.cumulatif, l.disponible, l.utilise] })),
          { genre: 'total', valeurs: ['', `Total ${titre.toLowerCase()}`, budget, cumulatif, budget - cumulatif, pourcent(cumulatif, budget)] },
        ] as LigneRapport[],
      };
    };
    const revenus = bloc('Revenu', 'Revenus');
    const depenses = bloc('Dépense', 'Dépenses');
    const b = revenus.budget - depenses.budget;
    const k = revenus.cumulatif - depenses.cumulatif;
    return {
      titre: 'État des résultats',
      colonnes: [T('Code GL'), T('Description'), M('Budget annuel'), M('Cumulatif'), M('Disponible'), { titre: '% utilisé', type: 'pourcent' }],
      lignes: [...revenus.rendu, ...depenses.rendu, { genre: 'total', valeurs: ['', 'BÉNÉFICE (PERTE)', b, k, b - k, pourcent(k, b)] }],
    };
  },

  bilan: (d, c) => {
    const soldes = calculerSoldes(d, { ...c, duCompte: '', auCompte: '' });
    const bloc = (titre: string, categories: string[], signe: 1 | -1, extra: LigneRapport[] = [], extraMontant = 0): [LigneRapport[], number] => {
      const lignes = soldes.filter((s) => categories.includes(s.categorie) && (s.fin || c.zeros));
      const total = somme(lignes, (s) => s.fin * signe) + extraMontant;
      return [[
        { genre: 'section', valeurs: ['', titre] },
        ...lignes.map((s): LigneRapport => ({ genre: 'ligne', valeurs: [s.code, s.nom, s.fin * signe] })),
        ...extra,
        { genre: 'total', valeurs: ['', `Total ${titre.toLowerCase()}`, total] },
      ], total];
    };
    const resultat = -somme(soldes.filter((s) => s.categorie === 'Revenu' || s.categorie === 'Dépense'), (s) => s.fin);
    const [actif] = bloc('ACTIF', ['Banque', 'Actif'], 1);
    const [passif, totalPassif] = bloc('PASSIF', ['Passif'], -1);
    const [avoir, totalAvoir] = bloc('AVOIR', ['Avoir'], -1, [{ genre: 'ligne', valeurs: ['', "Résultat de l'exercice", resultat] }], resultat);
    return {
      titre: 'Bilan', colonnes: [T('Code GL'), T('Description'), M('Solde')],
      lignes: [...actif, ...passif, ...avoir, { genre: 'total', valeurs: ['', 'TOTAL PASSIF ET AVOIR', totalPassif + totalAvoir] }],
    };
  },

  analyseComptes: (d, c) => {
    const lignes: LigneRapport[] = [];
    for (const s of calculerSoldes(d, c)) {
      const mouvements = d.transactions.filter((t) => t.periode >= c.dePeriode && t.periode <= c.aPeriode)
        .flatMap((t) => t.lignes.filter((l) => l.compte === s.code).map((l) => ({ t, l })))
        .sort((a, b) => a.t.date.localeCompare(b.t.date) || a.t.no - b.t.no);
      if (mouvements.length === 0 && !s.ouverture && !c.zeros) continue;
      lignes.push({ genre: 'section', valeurs: [s.code, s.nom, '', '', '', null, null, s.ouverture] });
      let solde = s.ouverture;
      for (const { t, l } of mouvements) {
        solde += l.debit - l.credit;
        lignes.push({ genre: 'ligne', valeurs: [t.periode, String(t.no), t.source, t.date, `${t.reference ? `${t.reference} - ` : ''}${l.description}`, l.debit || null, l.credit || null, solde] });
      }
      lignes.push({ genre: 'total', valeurs: ['', '', '', '', 'TOTAL DU COMPTE', s.debit, s.credit, s.fin] });
    }
    return {
      titre: 'Analyse des comptes',
      colonnes: [T('Pér.'), T('Tr.'), T('Src'), { titre: 'Date', type: 'date' }, T('Référence / description'), M('Débit'), M('Crédit'), M('Solde')],
      lignes,
    };
  },

  journalGL: (d, c) => {
    const transactions = d.transactions.filter((t) => t.periode >= c.dePeriode && t.periode <= c.aPeriode).sort((a, b) => a.no - b.no);
    const noms = new Map(d.comptes.map((x) => [x.code, x.nom]));
    const lignes = transactions.flatMap((t): LigneRapport[] => [
      { genre: 'section', valeurs: [`# ${t.no}`, `${t.date} · ${t.source} · ${t.description}`] },
      ...t.lignes.filter((l) => dansPlage(l.compte, c)).map((l): LigneRapport => ({ genre: 'ligne', valeurs: [l.compte, noms.get(l.compte) ?? '', l.description, l.debit || null, l.credit || null] })),
    ]);
    const toutes = transactions.flatMap((t) => t.lignes.filter((l) => dansPlage(l.compte, c)));
    lignes.push({ genre: 'total', valeurs: ['', 'TOTAL', '', somme(toutes, (l) => l.debit), somme(toutes, (l) => l.credit)] });
    return { titre: 'Journal GL', colonnes: [T('Code GL'), T('Nom'), T('Description'), M('Débit'), M('Crédit')], lignes };
  },

  journalAchats: (d, c) => ({
    titre: 'Journal des achats',
    colonnes: [{ titre: 'Date', type: 'date' }, T('# Fourn.'), T('No facture'), M('Sous-total'), M('TPS'), M('TVQ'), M('Total')],
    lignes: journal(d, c, d.facturesCap.map((f) => ({ f, tiers: f.fournisseur, numero: f.noFacture }))),
  }),

  journalVentes: (d, c) => ({
    titre: 'Journal des ventes',
    colonnes: [{ titre: 'Date', type: 'date' }, T('No client'), T('No facture'), M('Sous-total'), M('TPS'), M('TVQ'), M('Total')],
    lignes: journal(d, c, d.facturesCar.map((f) => ({ f, tiers: f.client, numero: String(f.no) }))),
  }),

  agePayer: (d, _c, jour) => ({
    titre: 'Âge des comptes à payer', colonnes: COLONNES_AGE('# Fourn.'),
    lignes: age(d.facturesCap, (f) => (f as FactureCap).fournisseur, new Map(d.fournisseurs.map((x) => [x.code, x.nom])), jour),
  }),
  ageRecevoir: (d, _c, jour) => ({
    titre: 'Âge des comptes à recevoir', colonnes: COLONNES_AGE('No client'),
    lignes: age(d.facturesCar, (f) => (f as FactureCar).client, new Map(d.clients.map((x) => [x.code, x.nom])), jour, nonDistribues(d)),
  }),

  auxiliaires: (d) => ({
    titre: 'Vérification des auxiliaires',
    colonnes: [T('Compte'), T('Auxiliaire'), M('Grand livre'), M('Total des factures'), M('Écart'), T('Constat')],
    lignes: verifierAuxiliaires(d).map((c) => ({ genre: 'ligne', valeurs: [c.compte, c.nom, c.grandLivre, c.auxiliaire, c.ecart, c.ecart === 0 ? 'Concordant' : 'À CORRIGER'] })),
  }),

  journalDecaissements: (d, c) => mouvementsDates('Journal des décaissements', ['# Fourn.', '# Pmt'], d, c,
    d.decaissements.map((x) => ({ date: x.date, periode: x.periode, tiers: x.fournisseur, numero: x.noPaiement, montant: x.montant, transaction: x.transaction, annule: x.annule }))),
  journalEncaissements: (d, c) => mouvementsDates('Journal des encaissements', ['No client', 'Lot'], d, c,
    d.encaissements.map((x) => ({ date: x.date, periode: x.periode, tiers: x.client, numero: String(x.lot), montant: x.montant, transaction: x.transaction, annule: x.annule }))),

  journalSalaires: (d, c) => {
    const annulations = new Map(d.transactions.filter((t) => t.renverse !== undefined).map((t) => [t.renverse!, t]));
    const dans = (p: string) => p >= c.dePeriode && p <= c.aPeriode;
    const lignes: LigneRapport[] = [];
    const totaux = [0, 0, 0, 0, 0, 0];
    for (const p of d.paies) {
      const annulation = p.annulee ? annulations.get(p.transaction) : undefined;
      for (const [visible, signe, date, suffixe] of [[dans(p.periode), 1, p.date, ''], [!!annulation && dans(annulation.periode), -1, annulation?.date ?? '', ' (annulation)']] as const) {
        if (!visible) continue;
        lignes.push({ genre: 'section', valeurs: [`Paie ${p.no}${suffixe}`, date, ...Array<null>(6).fill(null)] });
        for (const l of p.lignes) {
          const v = [l.brut, l.impot, l.rrq, l.rqap, l.ae, l.net].map((x) => x * signe);
          v.forEach((x, i) => { totaux[i]! += x; });
          lignes.push({ genre: 'ligne', valeurs: [l.employe, l.nom, ...v] });
        }
      }
    }
    lignes.push({ genre: 'total', valeurs: ['', 'TOTAL', ...totaux] });
    return { titre: 'Journal des salaires (taux fictifs)', colonnes: [T('No employé'), T('Nom'), M('Brut'), M('Impôt'), M('RRQ'), M('RQAP'), M('AE'), M('Net')], lignes };
  },

  historiqueFournisseurs: (d, c) => historique('Historique des fournisseurs', c, d.fournisseurs, d.facturesCap.map((f) => ({ f, tiers: f.fournisseur, numero: f.noFacture }))),
  historiqueClients: (d, c) => historique('Historique des clients', c, d.clients, d.facturesCar.map((f) => ({ f, tiers: f.client, numero: String(f.no) }))),

  etatsCompte: (d, _c, jour) => {
    const lignes: LigneRapport[] = [];
    const avances = nonDistribues(d);
    for (const client of d.clients.toSorted((a, b) => a.code.localeCompare(b.code))) {
      const ouvertes = d.facturesCar.filter((f) => f.client === client.code && f.solde !== 0);
      const avance = avances.get(client.code) ?? 0;
      if (ouvertes.length === 0 && !avance) continue;
      lignes.push({ genre: 'section', valeurs: [client.code, client.nom, null, null, null, null] });
      for (const f of ouvertes) lignes.push({ genre: 'ligne', valeurs: [String(f.no), f.date, f.dateDue, joursEntre(f.dateDue, jour) > 0 ? compter(joursEntre(f.dateDue, jour), 'jour') : '', f.total, f.solde] });
      if (avance) lignes.push({ genre: 'ligne', valeurs: ['', 'Encaissement non distribué', '', '', null, -avance] });
      lignes.push({ genre: 'total', valeurs: ['', 'À payer', '', '', null, somme(ouvertes, (f) => f.solde) - avance] });
    }
    return { titre: 'États de compte', colonnes: [T('No facture'), T('Date'), T('Date due'), T('Retard'), M('Total'), M('Solde')], lignes };
  },

  listeClients: (d) => ({
    titre: 'Liste des clients',
    colonnes: [T('No client'), T('Nom'), T('Ville'), T('Téléphone'), T('Terme'), T('Statut')],
    lignes: d.clients.toSorted((a, b) => a.code.localeCompare(b.code)).map((x) => ({ genre: 'ligne', valeurs: [x.code, x.nom, x.ville, x.telephone, x.terme, x.actif ? 'Actif' : 'Inactif'] })),
  }),
};

/** Paiements et encaissements : même règle que les factures, l'annulation paraît dans son propre mois. */
function mouvementsDates(titre: string, [tiers, numero]: [string, string], d: DonneesCompagnie, c: Criteres,
  source: { date: string; periode: string; tiers: string; numero: string; montant: number; transaction: number; annule: boolean }[]) {
  const dans = (p: string) => p >= c.dePeriode && p <= c.aPeriode;
  const annulations = new Map(d.transactions.filter((t) => t.renverse !== undefined).map((t) => [t.renverse!, t]));
  const m = source.flatMap((x) => {
    const a = x.annule ? annulations.get(x.transaction) : undefined;
    return [...(dans(x.periode) ? [x] : []), ...(a && dans(a.periode) ? [{ ...x, date: a.date, numero: `${x.numero} (annulation)`, montant: -x.montant }] : [])];
  }).sort((a, b) => a.date.localeCompare(b.date) || a.numero.localeCompare(b.numero));
  return {
    titre, colonnes: [{ titre: 'Date', type: 'date' }, T(tiers), T(numero), M('Montant')] as ColonneRapport[],
    lignes: [...m.map((x): LigneRapport => ({ genre: 'ligne', valeurs: [x.date, x.tiers, x.numero, x.montant] })), { genre: 'total', valeurs: ['', '', 'TOTAL', somme(m, (x) => x.montant)] }] as LigneRapport[],
  };
}

function historique(titre: string, c: Criteres, tiers: { code: string; nom: string }[], factures: { f: FactureCap | FactureCar; tiers: string; numero: string }[]) {
  const lignes: LigneRapport[] = [];
  const dedans = factures.filter(({ f }) => f.periode >= c.dePeriode && f.periode <= c.aPeriode);
  for (const t of tiers.toSorted((a, b) => a.code.localeCompare(b.code))) {
    const siennes = dedans.filter((x) => x.tiers === t.code).sort((a, b) => a.f.date.localeCompare(b.f.date));
    if (siennes.length === 0) continue;
    const valides = siennes.filter((x) => x.f.statut !== 'Annulée');
    lignes.push({ genre: 'section', valeurs: [t.code, t.nom, null, null, null, null] });
    for (const { f, numero } of siennes) lignes.push({ genre: 'ligne', valeurs: [f.date, numero, f.dateDue, f.statut, f.total, f.solde] });
    lignes.push({ genre: 'total', valeurs: ['', `${valides.length} facture(s) valide(s)`, '', '', somme(valides, (x) => x.f.total), somme(valides, (x) => x.f.solde)] });
  }
  return { titre, colonnes: [T('Date'), T('No facture'), T('Date due'), T('Statut'), M('Total'), M('Solde')], lignes };
}

/** Rapports qui ignorent la période : ils photographient la situation du jour. */
export const RAPPORTS_DU_JOUR = ['planComptable', 'agePayer', 'ageRecevoir', 'auxiliaires', 'etatsCompte', 'listeClients'];

export function produireRapport(d: DonneesCompagnie, cle: string, c: Criteres, aujourdhui: string): Rapport {
  const producteur = PRODUCTEURS[cle];
  if (!producteur) throw erreur('INTROUVABLE');
  validerPourRapport(cle, c);
  const sousTitre = RAPPORTS_DU_JOUR.includes(cle) ? `Au ${aujourdhui}` : `De la période ${libellePeriode(c.dePeriode)} à la période ${libellePeriode(c.aPeriode)}`;
  return { cle, compagnie: d.nom, sousTitre, genereLe: aujourdhui, ...producteur(d, c, aujourdhui) };
}
