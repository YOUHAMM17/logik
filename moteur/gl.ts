import type { Compte, LigneGL } from './types.ts';
import { erreur } from './erreurs.ts';
import { estMontant } from './montants.ts';
import { exigerFermable } from './periode.ts';
import { COMPTES_AUXILIAIRES, ecrire, renverser, usageControle, type Portee } from './ecritures.ts';

export function enregistrerCompte({ d }: Portee, p: { compte: Compte; creation: boolean }): Compte {
  const c = { ...p.compte, code: p.compte.code.trim(), nom: p.compte.nom.trim() };
  if (!c.code) throw erreur('VIDE', 'Code GL');
  if (!c.nom) throw erreur('VIDE', 'Nom');
  const existant = d.comptes.find((x) => x.code === c.code);
  if (p.creation) {
    if (existant) throw erreur('EXISTE', c.code);
    d.comptes.push(c);
    return c;
  }
  if (!existant) throw erreur('INTROUVABLE');
  if (!c.actif && existant.actif) exigerNonUtilise(c.code, d);
  Object.assign(existant, { nom: c.nom, groupe: c.groupe, actif: c.actif });
  return existant;
}

function exigerNonUtilise(code: string, d: Portee['d']): void {
  const usage = usageControle(code);
  if (usage) throw erreur('COMPTE_CONTROLE', code, usage);
  if (d.fournisseurs.some((f) => f.actif && f.compteAchat === code)) throw erreur('COMPTE_CONTROLE', code, 'Fournisseurs');
  if (d.clients.some((c) => c.actif && c.compteVente === code)) throw erreur('COMPTE_CONTROLE', code, 'Clients');
}

export function detruireCompte({ d }: Portee, p: { code: string }): { code: string } {
  const i = d.comptes.findIndex((c) => c.code === p.code);
  if (i < 0) throw erreur('INTROUVABLE');
  exigerNonUtilise(p.code, d);
  if (d.transactions.some((t) => t.lignes.some((l) => l.compte === p.code))) throw erreur('COMPTE_MOUVEMENT', p.code);
  d.comptes.splice(i, 1);
  return { code: p.code };
}

export function enregistrerTransaction(portee: Portee, p: { date: string; description: string; lignes: LigneGL[] }) {
  if (!p.description.trim()) throw erreur('VIDE', 'Description');
  p.lignes.forEach((l, i) => {
    if (COMPTES_AUXILIAIRES.includes(l.compte)) throw erreur('COMPTE_AUXILIAIRE', l.compte);
    if (l.compte && !l.debit && !l.credit) throw erreur('MONTANT', i + 1);
  });
  return ecrire(portee, { ...p, source: 'JG', reference: '' });
}

export function renverserTransaction(portee: Portee, p: { no: number }) {
  const origine = portee.d.transactions.find((t) => t.no === p.no);
  if (!origine || origine.source !== 'JG') throw erreur('INTROUVABLE');
  if (portee.d.transactions.some((t) => t.renverse === p.no)) throw erreur('DEJA_ANNULE', `la transaction ${p.no}`);
  return renverser(portee, p.no, `Renversement - ${origine.description}`);
}

/** Reçoit l'état voulu, jamais une bascule : répéter la demande donne le même résultat. */
export function definirPeriode({ d, ctx }: Portee, p: { annee: number; mois: number; ouverte: boolean }) {
  const periode = d.periodes.find((x) => x.annee === p.annee && x.mois === p.mois);
  if (!periode) throw erreur('INTROUVABLE');
  if (!p.ouverte && periode.ouverte && !ctx.pannes.has('periode')) exigerFermable(d, `${p.annee}-${String(p.mois).padStart(2, '0')}`);
  periode.ouverte = p.ouverte;
  return periode;
}

export function enregistrerBudget({ d }: Portee, p: { compte: string; montant: number }) {
  if (!d.comptes.some((c) => c.code === p.compte)) throw erreur('COMPTE_INCONNU', p.compte);
  if (!estMontant(p.montant)) throw erreur('MONTANT', 1);
  d.budgets[p.compte] = p.montant;
  return p;
}
