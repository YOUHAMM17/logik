import type { Comparaison, EcartTransaction } from '../comparaison.ts';
import type { CauseEcart, ExplicationEcart } from './contrats.ts';
import { formater } from '../montants.ts';

const chiffres = (n: number) => Math.abs(n).toString().split('').sort().join('');

/** Deux montants formés des mêmes chiffres et dont l'écart est divisible par 9 : inversion de saisie classique. */
export function estInversion(a: number, b: number): boolean {
  return a !== b && (a - b) % 9 === 0 && chiffres(a) === chiffres(b);
}

/** Transactions en cause que l'explication ne mentionne pas : une explication partielle doit se voir. */
export function transactionsOubliees(c: Comparaison, e: ExplicationEcart): number[] {
  const vues = new Set(e.causes.map((x) => x.transaction));
  return [...new Set(c.transactions.map((t) => t.no))].filter((n) => !vues.has(n));
}

/** Explication produite par gabarit, sans IA : sert de secours et de point de comparaison. */
export function expliquerLocalement(c: Comparaison): ExplicationEcart {
  if (c.conforme) {
    return { resume: `Les deux environnements concordent : ${c.valeursVerifiees} valeurs et ${c.transactionsVerifiees} transactions vérifiées.`, causes: [], prochaineEtape: 'Aucune action requise.' };
  }
  const compenses = new Set(c.compensations.map((x) => x.compte));
  // Une transaction touche au moins deux comptes : on l'explique une seule fois, sur sa première ligne.
  const uniques = [...new Map(c.transactions.toReversed().map((t) => [t.no, t])).values()].sort((a, b) => a.no - b.no);
  const causes = uniques.map((t): CauseEcart => ({
    transaction: t.no, compte: t.compte, explication: expliquer(t, compenses.has(t.compte)), verification: verification(t),
  }));
  const touches = [...new Set(c.colonnes.map((x) => x.compte))];
  const parties = [`${touches.length} compte(s) en écart dans le rapport, causés par ${new Set(c.transactions.map((t) => t.no)).size} transaction(s).`];
  if (c.compensations.length) {
    parties.push(`Attention : ${c.compensations.map((x) => `${x.compte} - ${x.nom}`).join(', ')} affiche un total identique alors que ses transactions diffèrent.`);
  }
  return { resume: parties.join(' '), causes, prochaineEtape: 'Corriger les transactions listées dans Test, puis relancer la comparaison.' };
}

function expliquer(t: EcartTransaction, compense: boolean): string {
  if (t.genre === 'absente_test') return `« ${t.description} » (${formater(Math.abs(t.acceptation!))}) existe dans Acceptation mais pas dans Test.`;
  if (t.genre === 'absente_acceptation') return `« ${t.description} » (${formater(Math.abs(t.test!))}) existe dans Test mais pas dans Acceptation.`;
  const base = `« ${t.description} » vaut ${formater(Math.abs(t.acceptation!))} dans Acceptation et ${formater(Math.abs(t.test!))} dans Test.`;
  if (compense) return `${base} L'écart est annulé par une autre transaction du même compte.`;
  return estInversion(t.acceptation!, t.test!) ? `${base} Mêmes chiffres dans un autre ordre : inversion de saisie probable.` : base;
}

function verification(t: EcartTransaction): string {
  if (t.genre === 'absente_test') return `Vérifier si la transaction ${t.no} a été rejetée à la migration.`;
  if (t.genre === 'absente_acceptation') return `Vérifier qui a créé la transaction ${t.no} dans Test.`;
  return `Comparer la transaction ${t.no} à sa pièce justificative.`;
}
