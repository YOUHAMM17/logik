import type { Compte, Categorie, FactureCap, Fournisseur, GroupeTaxes, LigneFacture, LigneGL } from './types.ts';
import { erreur } from './erreurs.ts';
import { ajouterJours } from './dates.ts';
import { calculerFacture, estMontant, formater, TAUX_TVQ } from './montants.ts';
import { CONTROLE, ecrire, exigerCompteActif, exigerDate, renverser, type Portee } from './ecritures.ts';

const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Un achat s'impute à une dépense ou à un actif, jamais à la banque ni à un compte de contrôle. */
const CATEGORIES_ACHAT: Categorie[] = ['Dépense', 'Actif'];

export function enregistrerFournisseur({ d }: Portee, p: { fournisseur: Fournisseur; creation: boolean }): Fournisseur {
  const f = { ...p.fournisseur, code: p.fournisseur.code.trim().toUpperCase(), nom: p.fournisseur.nom.trim() };
  if (!f.code) throw erreur('VIDE', '# Fourn.');
  if (!f.nom) throw erreur('VIDE', 'Nom');
  if (!f.type) throw erreur('VIDE', 'Type de fournisseur');
  if (f.noTps && !/^\d{9}\s?RT\s?\d{4}$/i.test(f.noTps.trim())) throw erreur('TPS');
  if (f.noTvq && !/^\d{10}\s?TQ\s?\d{4}$/i.test(f.noTvq.trim())) throw erreur('TVQ');
  if (f.neq && !/^(11|22|33|88)\d{8}$/.test(f.neq.trim())) throw erreur('NEQ');
  if (f.courriel && !COURRIEL.test(f.courriel.trim())) throw erreur('COURRIEL');
  if (f.compteAchat) exigerCompteActif(d, f.compteAchat);
  const existant = d.fournisseurs.find((x) => x.code === f.code);
  if (p.creation) {
    if (existant) throw erreur('EXISTE', f.code);
    d.fournisseurs.push(f);
    return f;
  }
  if (!existant) throw erreur('INTROUVABLE');
  return Object.assign(existant, f);
}

export function detruireFournisseur({ d }: Portee, p: { code: string }): { code: string } {
  const i = d.fournisseurs.findIndex((f) => f.code === p.code);
  if (i < 0) throw erreur('INTROUVABLE');
  if (d.facturesCap.some((f) => f.fournisseur === p.code)) throw erreur('FOURNISSEUR_UTILISE', p.code);
  d.fournisseurs.splice(i, 1);
  return p;
}

export interface SaisieFactureCap {
  fournisseur: string;
  noFacture: string;
  date: string;
  dateDue?: string;
  terme?: string;
  taxes?: GroupeTaxes;
  commentaire?: string;
  /** Montant total inscrit sur la facture papier : sert de contrôle, jamais de source. */
  montantTotal: number;
  lignes: LigneFacture[];
}

/** Valide et calcule sans rien inscrire. Partagé par la saisie manuelle et la saisie assistée. */
/** Comptes qu'une ligne de facture peut recevoir. Même règle pour l'écran, la consigne de l'IA et le contrôle. */
export const estCompteAchat = (c: Pick<Compte, 'code' | 'categorie'>): boolean =>
  CATEGORIES_ACHAT.includes(c.categorie) && !([CONTROLE.aRecevoir, CONTROLE.tpsARecevoir, CONTROLE.tvqARecevoir] as string[]).includes(c.code);

export function preparerFacture({ d, ctx }: Pick<Portee, 'd' | 'ctx'>, p: SaisieFactureCap) {
  const fournisseur = d.fournisseurs.find((f) => f.code === p.fournisseur.trim().toUpperCase());
  if (!p.fournisseur.trim()) throw erreur('VIDE', 'Fournisseur');
  if (!fournisseur) throw erreur('FOURNISSEUR_INCONNU', p.fournisseur);
  if (!fournisseur.actif) throw erreur('FOURNISSEUR_INACTIF', fournisseur.code);
  if (!p.noFacture.trim()) throw erreur('VIDE', 'No facture');
  if (d.facturesCap.some((f) => f.fournisseur === fournisseur.code && f.statut !== 'Annulée'
    && f.noFacture.toUpperCase() === p.noFacture.trim().toUpperCase())) throw erreur('FACTURE_DOUBLE', p.noFacture);
  exigerDate(p.date, 'Date de facture');
  if (p.dateDue) exigerDate(p.dateDue, 'Date due');
  const lignes = p.lignes.filter((l) => l.compte || l.montant);
  if (lignes.length === 0) throw erreur('FACTURE_LIGNES');
  lignes.forEach((l, i) => {
    if (!estMontant(l.montant) || l.montant === 0) throw erreur('MONTANT', i + 1);
    const compte = exigerCompteActif(d, l.compte);
    if (!estCompteAchat(compte)) throw erreur('COMPTE_INTERDIT', compte.code, compte.nom);
  });
  const taxes = p.taxes ?? fournisseur.taxes;
  // Panne volontaire « taxe » : taux de TVQ erroné, pour démontrer la détection d'une vraie régression.
  const calcul = calculerFacture(lignes, taxes, ctx.pannes.has('taxe') ? 9_500 : TAUX_TVQ);
  if (calcul.total !== p.montantTotal && !ctx.pannes.has('total')) throw erreur('FACTURE_TOTAL', formater(p.montantTotal), formater(calcul.total));
  return { fournisseur, lignes, taxes, calcul };
}

/** À partir de ce montant, une deuxième personne doit approuver la facture avant son paiement. */
export const SEUIL_APPROBATION = 500_000;

export function enregistrerFacture(portee: Portee, p: SaisieFactureCap): FactureCap {
  return inscrireFacture(portee, p, null);
}

/** « approuveePar » sert aux données de départ : une facture ancienne a déjà reçu son approbation. */
export function inscrireFacture(portee: Portee, p: SaisieFactureCap, approuveePar: string | null): FactureCap {
  const { d } = portee;
  const { fournisseur, lignes, taxes, calcul } = preparerFacture(portee, p);
  const no = d.prochainNo.factureCap;
  const ecriture: LigneGL[] = lignes.map((l, i) => {
    const montant = calcul.imputations[i]!;
    return {
      compte: l.compte,
      description: l.commentaire || fournisseur.nom,
      debit: Math.max(montant, 0),
      credit: Math.max(-montant, 0),
    };
  });
  const ajouter = (compte: string, description: string, debit: number) => {
    if (debit !== 0) ecriture.push({ compte, description, debit: Math.max(debit, 0), credit: Math.max(-debit, 0) });
  };
  ajouter(CONTROLE.tpsARecevoir, 'TPS', calcul.tpsRecuperable);
  ajouter(CONTROLE.tvqARecevoir, 'TVQ', calcul.tvqRecuperable);
  ajouter(CONTROLE.aPayer, fournisseur.nom, -calcul.total);

  const t = ecrire(portee, {
    date: p.date, source: 'AC', reference: p.noFacture.trim(), description: `${fournisseur.code} - ${fournisseur.nom}`, lignes: ecriture,
  });
  d.prochainNo.factureCap++;
  const terme = p.terme || fournisseur.terme;
  const jours = d.termes.find((x) => x.code === terme)?.jours ?? 30;
  const facture: FactureCap = {
    no, fournisseur: fournisseur.code, noFacture: p.noFacture.trim(), date: p.date,
    dateDue: p.dateDue || ajouterJours(p.date, jours), periode: t.periode, terme, taxes,
    commentaire: p.commentaire ?? '', lignes, sousTotal: calcul.sousTotal, tps: calcul.tps, tvq: calcul.tvq,
    total: calcul.total, solde: calcul.total, transaction: t.no, creePar: portee.session.utilisateur,
    statut: Math.abs(calcul.total) >= SEUIL_APPROBATION && !approuveePar ? 'À approuver' : 'À payer',
    ...(approuveePar && Math.abs(calcul.total) >= SEUIL_APPROBATION ? { approbation: { par: approuveePar, date: p.date } } : {}),
  };
  d.facturesCap.push(facture);
  return facture;
}

export function annulerFacture(portee: Portee, p: { no: number }): FactureCap {
  const f = portee.d.facturesCap.find((x) => x.no === p.no);
  if (!f) throw erreur('INTROUVABLE');
  if (f.statut === 'Annulée') throw erreur('DEJA_ANNULE', `la facture ${f.noFacture}`);
  if (f.solde !== f.total) throw erreur('FACTURE_PAYEE', f.noFacture);
  renverser(portee, f.transaction, `Annulation - facture ${f.noFacture}`);
  f.statut = 'Annulée';
  f.solde = 0;
  return f;
}

function exigerApprouvable({ d, ctx, session }: Portee, no: number): FactureCap {
  const f = d.facturesCap.find((x) => x.no === no);
  if (!f) throw erreur('INTROUVABLE');
  if (f.statut !== 'À approuver') throw erreur('NON_APPROUVABLE', f.noFacture);
  if (f.creePar === session.utilisateur && !ctx.pannes.has('separation')) throw erreur('SEPARATION');
  return f;
}

export function approuverFacture(portee: Portee, p: { no: number }): FactureCap {
  const f = exigerApprouvable(portee, p.no);
  f.statut = 'À payer';
  f.approbation = { par: portee.session.utilisateur, date: portee.ctx.aujourdhui };
  return f;
}

/** Refuser annule la facture par écriture inverse et garde le motif. */
export function refuserFacture(portee: Portee, p: { no: number; motif: string }): FactureCap {
  const f = exigerApprouvable(portee, p.no);
  if (!p.motif.trim()) throw erreur('VIDE', 'Motif du refus');
  renverser(portee, f.transaction, `Refus - facture ${f.noFacture}`);
  Object.assign(f, { statut: 'Annulée', solde: 0, motifRefus: p.motif.trim() });
  return f;
}

/** Un décaissement par fournisseur, qui solde toutes ses factures sélectionnées. */
export function payerEnLot(portee: Portee, p: { date: string; factures: number[] }) {
  const { d } = portee;
  if (p.factures.length === 0) throw erreur('PAIEMENT_VIDE');
  exigerDate(p.date, 'Date paiement');
  const choisies = [...new Set(p.factures)].map((no) => {
    const f = d.facturesCap.find((x) => x.no === no);
    if (!f || f.statut !== 'À payer') throw erreur('FACTURE_NON_PAYABLE', f?.noFacture ?? no);
    return f;
  });
  const parFournisseur = Map.groupBy(choisies, (f) => f.fournisseur);
  return [...parFournisseur].map(([code, factures]) => {
    const fournisseur = d.fournisseurs.find((f) => f.code === code)!;
    const montant = factures.reduce((s, f) => s + f.solde, 0);
    const noPaiement = `${fournisseur.modePaiement === 'CH' ? '' : 'T'}${d.prochainNo.cheque}`;
    const t = ecrire(portee, {
      date: p.date, source: 'DE', reference: noPaiement, description: `Paiement - ${fournisseur.nom}`,
      lignes: [
        { compte: CONTROLE.aPayer, description: fournisseur.nom, debit: montant, credit: 0 },
        { compte: CONTROLE.banque, description: fournisseur.nom, debit: 0, credit: montant },
      ],
    });
    d.prochainNo.cheque++;
    const decaissement = {
      no: d.prochainNo.decaissement++, noPaiement, type: fournisseur.modePaiement, date: p.date, periode: t.periode,
      fournisseur: code, montant, factures: factures.map((f) => ({ no: f.no, montant: f.solde })), annule: false, transaction: t.no,
    };
    factures.forEach((f) => { f.solde = 0; f.statut = 'Payée'; });
    d.decaissements.push(decaissement);
    return decaissement;
  });
}

export function annulerDecaissement(portee: Portee, p: { no: number }) {
  const { d } = portee;
  const x = d.decaissements.find((e) => e.no === p.no);
  if (!x) throw erreur('INTROUVABLE');
  if (x.annule) throw erreur('DEJA_ANNULE', `le paiement ${x.noPaiement}`);
  renverser(portee, x.transaction, `Annulation - paiement ${x.noPaiement}`);
  x.annule = true;
  for (const { no, montant } of x.factures) {
    const f = d.facturesCap.find((e) => e.no === no)!;
    f.solde += montant;
    f.statut = 'À payer';
  }
  return x;
}
