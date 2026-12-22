import type { Contexte, DonneesCompagnie, LigneGL, Session, Source, TransactionGL } from './types.ts';
import { erreur } from './erreurs.ts';
import { estDate, periodeDe } from './dates.ts';
import { estMontant, formater } from './montants.ts';

/** Comptes de contrôle utilisés par les écritures automatiques. */
export const CONTROLE = {
  banque: '111100',
  aRecevoir: '113200',
  tpsARecevoir: '113250',
  tvqARecevoir: '113260',
  aPayer: '212100',
  tpsAPayer: '213250',
  tvqAPayer: '213260',
  avoir: '311000',
  retenues: '212400',
  salaires: '611000',
  chargesSociales: '611500',
} as const;

const USAGE_CONTROLE: Record<string, string> = {
  [CONTROLE.banque]: 'Contrôle des comptes à payer',
  [CONTROLE.aPayer]: 'Contrôle des comptes à payer',
  [CONTROLE.tpsARecevoir]: 'Contrôle des comptes à payer',
  [CONTROLE.tvqARecevoir]: 'Contrôle des comptes à payer',
  [CONTROLE.aRecevoir]: 'Contrôle des comptes à recevoir',
  [CONTROLE.tpsAPayer]: 'Contrôle des comptes à recevoir',
  [CONTROLE.tvqAPayer]: 'Contrôle des comptes à recevoir',
  [CONTROLE.avoir]: 'Contrôle du GL',
  [CONTROLE.retenues]: 'Contrôle de la paie',
  [CONTROLE.salaires]: 'Contrôle de la paie',
  [CONTROLE.chargesSociales]: 'Contrôle de la paie',
};

export function usageControle(code: string): string | null {
  return USAGE_CONTROLE[code] ?? null;
}

/** Comptes dont le solde doit toujours égaler celui de l'auxiliaire. */
export const COMPTES_AUXILIAIRES: string[] = [CONTROLE.aPayer, CONTROLE.aRecevoir];

/** Tout ce dont une action a besoin : données de la compagnie, session et contexte. */
export interface Portee {
  d: DonneesCompagnie;
  ctx: Contexte;
  session: Session;
}

export function exigerDate(date: string, champ: string): void {
  if (!estDate(date)) throw erreur('DATE', champ);
}

export function exigerPeriodeOuverte(d: DonneesCompagnie, date: string): string {
  const periode = periodeDe(date);
  const trouvee = d.periodes.find((p) => `${p.annee}-${String(p.mois).padStart(2, '0')}` === periode);
  if (!trouvee?.ouverte) throw erreur('PERIODE_FERMEE', periode);
  return periode;
}

export function exigerCompteActif(d: DonneesCompagnie, code: string) {
  const compte = d.comptes.find((c) => c.code === code);
  if (!compte) throw erreur('COMPTE_INCONNU', code);
  if (!compte.actif) throw erreur('COMPTE_INACTIF', code);
  return compte;
}

/**
 * Point de passage unique de toute écriture au grand livre.
 * Garanties : au moins deux lignes, comptes actifs, période ouverte, débits = crédits.
 */
export function ecrire(
  { d, session }: Portee,
  e: { date: string; source: Source; reference: string; description: string; lignes: LigneGL[]; renverse?: number },
): TransactionGL {
  exigerDate(e.date, 'Date');
  const lignes = e.lignes.filter((l) => l.compte || l.debit || l.credit);
  if (lignes.length < 2) throw erreur('LIGNES');
  lignes.forEach((l, i) => {
    exigerCompteActif(d, l.compte);
    if (!estMontant(l.debit) || !estMontant(l.credit) || l.debit < 0 || l.credit < 0) throw erreur('MONTANT', i + 1);
    if (l.debit > 0 && l.credit > 0) throw erreur('LIGNE_DEUX_COTES', i + 1);
  });
  const solde = lignes.reduce((s, l) => s + l.debit - l.credit, 0);
  if (solde !== 0) throw erreur('NON_BALANCEE', formater(solde));
  const periode = exigerPeriodeOuverte(d, e.date);

  const transaction: TransactionGL = {
    no: d.prochainNo.transaction++,
    date: e.date,
    periode,
    source: e.source,
    reference: e.reference,
    description: e.description,
    lignes,
    creePar: session.utilisateur,
    ...(e.renverse === undefined ? {} : { renverse: e.renverse }),
  };
  d.transactions.push(transaction);
  return transaction;
}

/** Écriture inverse : on n'efface jamais une transaction inscrite au grand livre. */
export function renverser(portee: Portee, no: number, description: string): TransactionGL {
  const origine = portee.d.transactions.find((t) => t.no === no);
  if (!origine) throw erreur('INTROUVABLE');
  return ecrire(portee, {
    date: portee.ctx.aujourdhui,
    source: origine.source,
    reference: origine.reference,
    description,
    lignes: origine.lignes.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    renverse: no,
  });
}

/** Signe naturel : les actifs et dépenses augmentent au débit, le reste au crédit. */
export function estDebiteur(categorie: string): boolean {
  return categorie === 'Banque' || categorie === 'Actif' || categorie === 'Dépense';
}
