import type { DonneesCompagnie, TransactionGL } from './types.ts';
import { calculerResultats, calculerSoldes, type Criteres } from './rapports.ts';

export type RapportComparable = 'balance' | 'etatResultats';

export interface EcartColonne { compte: string; nom: string; colonne: string; acceptation: number; test: number; ecart: number }

export interface EcartTransaction {
  genre: 'montant' | 'absente_test' | 'absente_acceptation';
  no: number;
  date: string;
  source: string;
  reference: string;
  description: string;
  compte: string;
  /** Débit moins crédit dans chaque environnement ; null si la transaction y est absente. */
  acceptation: number | null;
  test: number | null;
  ecart: number;
}

export interface Comparaison {
  rapport: RapportComparable;
  compagnie: string;
  criteres: Criteres;
  conforme: boolean;
  comptesVerifies: number;
  valeursVerifiees: number;
  transactionsVerifiees: number;
  colonnes: EcartColonne[];
  transactions: EcartTransaction[];
  /** Comptes dont le total est identique alors que les transactions diffèrent : le faux « CONFORME ». */
  compensations: { compte: string; nom: string; transactions: number }[];
}

const mouvement = (t: TransactionGL, compte: string) => t.lignes.filter((l) => l.compte === compte).reduce((s, l) => s + l.debit - l.credit, 0);

export function comparer(acceptation: DonneesCompagnie, test: DonneesCompagnie, rapport: RapportComparable, criteres: Criteres): Comparaison {
  const colonnes: EcartColonne[] = [];
  const noter = (compte: string, nom: string, valeurs: Record<string, [number, number]>) => {
    for (const [colonne, [a, b]] of Object.entries(valeurs)) {
      if (a !== b) colonnes.push({ compte, nom, colonne, acceptation: a, test: b, ecart: b - a });
    }
    return Object.keys(valeurs).length;
  };

  let comptesVerifies = 0;
  let valeursVerifiees = 0;
  const examines = new Map<string, string>();
  if (rapport === 'balance') {
    const autres = new Map(calculerSoldes(test, criteres).map((s) => [s.code, s]));
    for (const s of calculerSoldes(acceptation, criteres)) {
      const o = autres.get(s.code) ?? { ouverture: 0, debit: 0, credit: 0, fin: 0 };
      comptesVerifies++;
      examines.set(s.code, s.nom);
      valeursVerifiees += noter(s.code, s.nom, {
        "Solde d'ouverture": [s.ouverture, o.ouverture], Débit: [s.debit, o.debit], Crédit: [s.credit, o.credit], 'Solde de fin': [s.fin, o.fin],
      });
    }
  } else {
    const autres = new Map(calculerResultats(test, criteres).map((s) => [s.code, s]));
    for (const s of calculerResultats(acceptation, criteres)) {
      const o = autres.get(s.code) ?? { budget: 0, cumulatif: 0, disponible: 0 };
      comptesVerifies++;
      examines.set(s.code, s.nom);
      valeursVerifiees += noter(s.code, s.nom, { 'Budget annuel': [s.budget, o.budget], Cumulatif: [s.cumulatif, o.cumulatif], Disponible: [s.disponible, o.disponible] });
    }
  }

  // Les transactions sont comparées même quand les totaux concordent : deux écarts peuvent se compenser.
  const dansPeriode = (t: TransactionGL) => t.periode >= criteres.dePeriode && t.periode <= criteres.aPeriode;
  const cote = (d: DonneesCompagnie) => new Map(d.transactions.filter(dansPeriode).map((t) => [t.no, t]));
  const [a, b] = [cote(acceptation), cote(test)];
  const transactions: EcartTransaction[] = [];
  const numeros = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
  for (const no of numeros) {
    const [ta, tb] = [a.get(no), b.get(no)];
    const t = (ta ?? tb)!;
    const comptes = new Set([...(ta?.lignes ?? []), ...(tb?.lignes ?? [])].map((l) => l.compte));
    for (const compte of comptes) {
      if (!examines.has(compte)) continue;
      const va = ta ? mouvement(ta, compte) : null;
      const vb = tb ? mouvement(tb, compte) : null;
      if (va === vb) continue;
      transactions.push({
        genre: ta && tb ? 'montant' : ta ? 'absente_test' : 'absente_acceptation',
        no, date: t.date, source: t.source, reference: t.reference, description: t.description, compte,
        acceptation: va, test: vb, ecart: (vb ?? 0) - (va ?? 0),
      });
    }
  }

  const enEcart = new Set(colonnes.map((c) => c.compte));
  const compensations = [...Map.groupBy(transactions, (t) => t.compte)]
    .filter(([compte]) => !enEcart.has(compte))
    .map(([compte, liste]) => ({ compte, nom: examines.get(compte) ?? compte, transactions: liste.length }));

  return {
    rapport, compagnie: acceptation.nom, criteres, conforme: colonnes.length === 0 && transactions.length === 0,
    comptesVerifies, valeursVerifiees, transactionsVerifiees: numeros.length, colonnes, transactions, compensations,
  };
}
