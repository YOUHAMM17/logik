import type { DonneesCompagnie, LigneReleve, Releve } from '../types.ts';
import { CONTROLE } from '../ecritures.ts';
import { enCirculation, estCompteAjustement, trouverGroupes, type MouvementBanque } from '../conciliation.ts';
import { estInversion } from './ecarts.ts';

/** Ce que l'IA reçoit : seulement ce que le code n'a pas su régler. Montants en cents. */
export interface EntreeConciliation {
  lignes: Pick<LigneReleve, 'no' | 'date' | 'description' | 'montant'>[];
  circulation: (Pick<MouvementBanque, 'no' | 'date' | 'description' | 'montant'> & { /** Comptes de l'autre côté de l'écriture. */ contreparties: string[] })[];
  comptes: { code: string; nom: string; categorie: string }[];
}
export interface PropositionReglement { ligne: number; action: 'apparier' | 'ecart' | 'ecriture' | 'examiner'; transactions: number[]; compte: string | null; explication: string }
export interface Rapprochement { propositions: PropositionReglement[] }

export function entreeConciliation(d: DonneesCompagnie, r: Releve): EntreeConciliation {
  const groupees = new Set(trouverGroupes(d, r).map((g) => g.ligne));
  return {
    lignes: r.lignes.filter((l) => l.mode === null && !groupees.has(l.no)).map(({ no, date, description, montant }) => ({ no, date, description, montant })),
    circulation: enCirculation(d, r).map(({ no, date, description, montant }) => ({ no, date, description, montant, contreparties: [...new Set(d.transactions.find((t) => t.no === no)!.lignes.map((l) => l.compte).filter((c) => c !== CONTROLE.banque))] })),
    comptes: d.comptes.filter(estCompteAjustement).map(({ code, nom, categorie }) => ({ code, nom, categorie })),
  };
}

/** L'IA oublie parfois le compte d'un écart. S'il n'y en a qu'un de possible, celui de la transaction choisie, le code le remplit. */
export function completerReglement(e: EntreeConciliation, p: PropositionReglement): PropositionReglement {
  if (p.action !== 'ecart' || p.compte !== null) return p;
  const possibles = [...new Set(p.transactions.flatMap((no) => e.circulation.find((t) => t.no === no)?.contreparties ?? []))].filter((c) => e.comptes.some((x) => x.code === c));
  return possibles.length === 1 ? { ...p, compte: possibles[0]! } : p;
}

/** Contrôle arithmétique d'une proposition : l'explication ne compte pas, seuls les montants tranchent. */
export function verifierReglement(e: EntreeConciliation, p: PropositionReglement): { ok: boolean; ecart: number; detail: string } {
  const ligne = e.lignes.find((l) => l.no === p.ligne)!;
  const choisies = p.transactions.map((no) => e.circulation.find((t) => t.no === no));
  const ecart = ligne.montant - choisies.reduce((s, t) => s + (t?.montant ?? 0), 0);
  const permis = p.compte !== null && e.comptes.some((c) => c.code === p.compte);
  const [ok, detail] = p.action === 'examiner' ? [true, 'Rien à inscrire : à vérifier avec la banque']
    : choisies.includes(undefined) ? [false, "Cite une transaction qui n'est pas en circulation"]
    : p.action === 'apparier' ? [choisies.length > 0 && ecart === 0, ecart === 0 ? 'Les montants concordent' : 'Les montants ne concordent pas']
    : p.action === 'ecart' ? [choisies.length > 0 && ecart !== 0 && permis, permis ? "L'écart ira au compte choisi" : 'Compte refusé']
    : [choisies.length === 0 && permis, permis ? 'Une écriture sera ajoutée' : 'Compte refusé'];
  return { ok, ecart, detail };
}

/** Règles sans IA : les frais reconnaissables et les chiffres inversés. Le reste demande une personne. */
export function rapprocherLocalement(e: EntreeConciliation): Rapprochement {
  return { propositions: e.lignes.map((l): PropositionReglement => {
    const frais = e.comptes.find((c) => c.nom === 'Frais bancaires');
    if (/\bFRAIS\b/i.test(l.description) && l.montant < 0 && frais) return { ligne: l.no, action: 'ecriture', transactions: [], compte: frais.code, explication: 'Frais de la banque, absents du grand livre.' };
    const inversee = e.circulation.find((t) => Math.sign(t.montant) === Math.sign(l.montant) && estInversion(t.montant, l.montant));
    const compte = inversee?.contreparties.find((c) => e.comptes.some((x) => x.code === c)) ?? null;
    if (inversee && compte) return { ligne: l.no, action: 'ecart', transactions: [inversee.no], compte, explication: `Mêmes chiffres dans un autre ordre que la transaction ${inversee.no} : inversion probable.` };
    return { ligne: l.no, action: 'examiner', transactions: [], compte: null, explication: 'Aucune règle ne reconnaît ce mouvement.' };
  }) };
}
