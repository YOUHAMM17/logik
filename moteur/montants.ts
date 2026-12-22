import type { GroupeTaxes, LigneFacture } from './types.ts';

/** Taux exprimés en cent-millièmes pour rester en arithmétique entière. */
export const TAUX_TPS = 5_000;
export const TAUX_TVQ = 9_975;

/** Part récupérable par groupe de taxes, en pourcentage. Valeurs fictives du prototype. */
export const RECUPERATION: Record<GroupeTaxes, number> = { AUCUNE: 0, COMPLETE: 100, PARTIELLE: 50 };

export const LIBELLES_TAXES: Record<GroupeTaxes, string> = {
  AUCUNE: 'Sans taxe',
  COMPLETE: 'Taxes récupérables',
  PARTIELLE: 'Taxes récup. partiellement',
};

/** Plafond d'un montant : au-delà, les sommes pourraient perdre des cents. */
export const MONTANT_MAX = 99_999_999_999;
export const estMontant = (v: number) => Number.isSafeInteger(v) && Math.abs(v) <= MONTANT_MAX;

export function arrondir(valeur: number): number {
  return valeur < 0 ? -Math.round(-valeur) : Math.round(valeur);
}

export function taxe(base: number, taux: number): number {
  return arrondir((base * taux) / 100_000);
}

/** « 1 234,56 » : format français canadien, espace insécable aux milliers. */
export function formater(cents: number): string {
  const absolu = Math.abs(cents);
  const entier = Math.floor(absolu / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  const signe = cents < 0 ? '-' : '';
  return `${signe}${entier},${(absolu % 100).toString().padStart(2, '0')}`;
}

/** Accepte « 1 234,56 », « 1234.56 », « 1,234.56 » ou « 1234 ». Retourne null si le texte n'est pas un montant permis. */
export function lireMontant(texte: string): number | null {
  const serre = texte.replace(/[\s\u00a0$]/g, '');
  const propre = /^-?\d{1,3}(,\d{3})+\.\d{2}$/.test(serre) ? serre.replaceAll(',', '') : serre.replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(propre)) return null;
  const cents = arrondir(Number(propre) * 100);
  return estMontant(cents) ? cents : null;
}

export interface CalculFacture {
  sousTotal: number;
  tps: number;
  tvq: number;
  total: number;
  tpsRecuperable: number;
  tvqRecuperable: number;
  /** Montant imputé à chaque ligne, taxes non récupérables comprises. */
  imputations: number[];
}

/**
 * Calcule taxes et imputations d'une facture d'achat.
 * La part non récupérable des taxes est répartie au prorata sur les lignes taxables ;
 * le reste d'arrondi va à la plus grosse ligne pour que l'écriture balance au cent près.
 */
export function calculerFacture(
  lignes: Pick<LigneFacture, 'montant' | 'taxable'>[],
  groupe: GroupeTaxes,
  tauxTvq: number = TAUX_TVQ,
): CalculFacture {
  const sousTotal = lignes.reduce((s, l) => s + l.montant, 0);
  const base = groupe === 'AUCUNE' ? 0 : lignes.reduce((s, l) => s + (l.taxable ? l.montant : 0), 0);
  const tps = taxe(base, TAUX_TPS);
  const tvq = taxe(base, tauxTvq);
  const part = RECUPERATION[groupe];
  const tpsRecuperable = arrondir((tps * part) / 100);
  const tvqRecuperable = arrondir((tvq * part) / 100);
  const nonRecuperable = tps + tvq - tpsRecuperable - tvqRecuperable;

  const imputations = lignes.map((l) => l.montant);
  if (nonRecuperable !== 0 && base !== 0) {
    let reparti = 0;
    let plusGrosse = -1;
    lignes.forEach((l, i) => {
      if (!l.taxable) return;
      const quote = arrondir((nonRecuperable * l.montant) / base);
      imputations[i]! += quote;
      reparti += quote;
      if (plusGrosse < 0 || Math.abs(l.montant) > Math.abs(lignes[plusGrosse]!.montant)) plusGrosse = i;
    });
    imputations[plusGrosse]! += nonRecuperable - reparti;
  }
  return { sousTotal, tps, tvq, total: sousTotal + tps + tvq, tpsRecuperable, tvqRecuperable, imputations };
}
