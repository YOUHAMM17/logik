import type { DonneesCompagnie, Employe, LignePaie, Paie } from './types.ts';
import { erreur } from './erreurs.ts';
import { arrondir, estMontant, taxe } from './montants.ts';
import { CONTROLE, ecrire, exigerDate, renverser, type Portee } from './ecritures.ts';

/**
 * Taux uniformes FICTIFS, en cent-millièmes. Une vraie paie applique des tables,
 * des exemptions et des plafonds : ce prototype n'en tient volontairement pas compte.
 */
export const TAUX_PAIE = { impot: 18_000, rrq: 5_500, rqap: 500, ae: 1_500, employeur: 9_000 };
const HEURES_MAX = 20_000;

export interface HeuresSaisies { employe: string; heures: number; supplementaires: number }

/** Heures en centièmes ; les heures supplémentaires sont payées une fois et demie. */
export function calculerLigne(e: Employe, h: HeuresSaisies): LignePaie {
  const brut = arrondir((h.heures * e.taux) / 100) + arrondir((h.supplementaires * e.taux * 3) / 200);
  const [impot, rrq, rqap, ae] = [TAUX_PAIE.impot, TAUX_PAIE.rrq, TAUX_PAIE.rqap, TAUX_PAIE.ae].map((t) => taxe(brut, t)) as [number, number, number, number];
  return { employe: e.code, nom: e.nom, heures: h.heures, supplementaires: h.supplementaires, brut, impot, rrq, rqap, ae, net: brut - impot - rrq - rqap - ae };
}

export function calculerPaie(d: DonneesCompagnie, saisies: HeuresSaisies[]) {
  const lignes = saisies.filter((h) => h.heures || h.supplementaires).map((h) => {
    const e = d.employes.find((x) => x.code === h.employe && x.actif);
    if (!e) throw erreur('EMPLOYE_INCONNU', h.employe);
    if (![h.heures, h.supplementaires].every((v) => Number.isInteger(v) && v >= 0 && v <= HEURES_MAX)) throw erreur('HEURES', e.nom);
    return calculerLigne(e, h);
  });
  if (lignes.length === 0) throw erreur('PAIE_VIDE');
  const total = (f: (l: LignePaie) => number) => lignes.reduce((s, l) => s + f(l), 0);
  const [brut, net] = [total((l) => l.brut), total((l) => l.net)];
  return { lignes, brut, net, retenues: brut - net, chargesEmployeur: taxe(brut, TAUX_PAIE.employeur) };
}

export function enregistrerPaie(portee: Portee, p: { date: string; heures: HeuresSaisies[] }): Paie {
  const { d } = portee;
  exigerDate(p.date, 'Date de paie');
  const calcul = calculerPaie(d, p.heures);
  const no = d.prochainNo.paie;
  const t = ecrire(portee, {
    date: p.date, source: 'PA', reference: `Paie ${no}`, description: `Paie ${no}, ${calcul.lignes.length} employé(s)`,
    lignes: [
      { compte: CONTROLE.salaires, description: 'Salaires bruts', debit: calcul.brut, credit: 0 },
      { compte: CONTROLE.chargesSociales, description: "Part de l'employeur", debit: calcul.chargesEmployeur, credit: 0 },
      { compte: CONTROLE.retenues, description: 'Retenues et charges à remettre', debit: 0, credit: calcul.retenues + calcul.chargesEmployeur },
      { compte: CONTROLE.banque, description: 'Salaires nets versés', debit: 0, credit: calcul.net },
    ],
  });
  d.prochainNo.paie++;
  const paie: Paie = { no, date: p.date, periode: t.periode, ...calcul, annulee: false, transaction: t.no };
  d.paies.push(paie);
  return paie;
}

export function annulerPaie(portee: Portee, p: { no: number }): Paie {
  const paie = portee.d.paies.find((x) => x.no === p.no);
  if (!paie) throw erreur('INTROUVABLE');
  if (paie.annulee) throw erreur('DEJA_ANNULE', `la paie ${paie.no}`);
  renverser(portee, paie.transaction, `Annulation - paie ${paie.no}`);
  paie.annulee = true;
  return paie;
}

export function enregistrerEmploye({ d }: Portee, p: { employe: Employe; creation: boolean }): Employe {
  const e = { ...p.employe, code: p.employe.code.trim().toUpperCase(), nom: p.employe.nom.trim() };
  if (!e.code) throw erreur('VIDE', 'No employé');
  if (!e.nom) throw erreur('VIDE', 'Nom');
  if (!estMontant(e.taux) || e.taux <= 0) throw erreur('MONTANT', 1);
  if (!Number.isInteger(e.heures) || e.heures < 0 || e.heures > HEURES_MAX) throw erreur('HEURES', e.nom);
  exigerDate(e.embauche, "Date d'embauche");
  const existant = d.employes.find((x) => x.code === e.code);
  if (p.creation) {
    if (existant) throw erreur('EXISTE', e.code);
    d.employes.push(e);
    return e;
  }
  if (!existant) throw erreur('INTROUVABLE');
  return Object.assign(existant, e);
}

export function detruireEmploye({ d }: Portee, p: { code: string }) {
  const i = d.employes.findIndex((e) => e.code === p.code);
  if (i < 0) throw erreur('INTROUVABLE');
  if (d.paies.some((x) => x.lignes.some((l) => l.employe === p.code))) throw erreur('EMPLOYE_UTILISE', p.code);
  d.employes.splice(i, 1);
  return p;
}
