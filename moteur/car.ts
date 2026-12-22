import type { Client, FactureCar, GroupeTaxes, LigneGL } from './types.ts';
import { erreur } from './erreurs.ts';
import { ajouterJours } from './dates.ts';
import { calculerFacture, estMontant, formater, TAUX_TVQ } from './montants.ts';
import { CONTROLE, ecrire, exigerCompteActif, exigerDate, renverser, type Portee } from './ecritures.ts';

export function enregistrerClient({ d, ctx }: Portee, p: { client: Client; creation: boolean }): Client {
  const c = { ...p.client, code: p.client.code.trim().toUpperCase(), nom: p.client.nom.trim() };
  if (!c.code) throw erreur('VIDE', 'No client');
  if (!c.nom) throw erreur('VIDE', 'Nom');
  if (c.courriel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.courriel)) throw erreur('COURRIEL');
  if (c.compteVente) exigerCompteActif(d, c.compteVente);
  const existant = d.clients.find((x) => x.code === c.code);
  if (p.creation) {
    if (existant) throw erreur('EXISTE', c.code);
    c.creeLe = ctx.aujourdhui;
    d.clients.push(c);
    return c;
  }
  if (!existant) throw erreur('INTROUVABLE');
  return Object.assign(existant, c, { creeLe: existant.creeLe });
}

export function detruireClient({ d }: Portee, p: { code: string }) {
  const i = d.clients.findIndex((c) => c.code === p.code);
  if (i < 0) throw erreur('INTROUVABLE');
  if (d.facturesCar.some((f) => f.client === p.code)) throw erreur('CLIENT_UTILISE', p.code);
  d.clients.splice(i, 1);
  return p;
}

export interface SaisieFactureCar {
  client: string;
  date: string;
  dateDue?: string;
  terme?: string;
  taxes?: GroupeTaxes;
  remarque?: string;
  lignes: { compte: string; commentaire: string; taxable: boolean; quantite: number; prix: number }[];
}

export function enregistrerFactureCar(portee: Portee, p: SaisieFactureCar): FactureCar {
  const { d } = portee;
  if (!p.client.trim()) throw erreur('VIDE', 'No client');
  const client = d.clients.find((c) => c.code === p.client.trim().toUpperCase());
  if (!client) throw erreur('CLIENT_INCONNU', p.client);
  if (!client.actif) throw erreur('CLIENT_INACTIF', client.code);
  exigerDate(p.date, 'Date fact.');
  if (p.dateDue) exigerDate(p.dateDue, 'Date due');
  if (p.lignes.length === 0) throw erreur('FACTURE_LIGNES');
  const lignes = p.lignes.map((l, i) => {
    const montant = Math.round(l.quantite * l.prix);
    if (!estMontant(montant) || montant <= 0) throw erreur('MONTANT', i + 1);
    const compte = exigerCompteActif(d, l.compte);
    if (compte.categorie !== 'Revenu') throw erreur('COMPTE_INTERDIT', compte.code, compte.nom);
    return { ...l, montant };
  });
  const taxes = p.taxes ?? client.taxes;
  const calcul = calculerFacture(lignes, taxes, portee.ctx.pannes.has('taxe') ? 9_500 : TAUX_TVQ);
  const no = d.prochainNo.factureCar;
  const ecriture: LigneGL[] = [
    { compte: CONTROLE.aRecevoir, description: client.nom, debit: calcul.total, credit: 0 },
    ...lignes.map((l) => ({ compte: l.compte, description: l.commentaire || client.nom, debit: 0, credit: l.montant })),
  ];
  if (calcul.tps) ecriture.push({ compte: CONTROLE.tpsAPayer, description: 'TPS', debit: 0, credit: calcul.tps });
  if (calcul.tvq) ecriture.push({ compte: CONTROLE.tvqAPayer, description: 'TVQ', debit: 0, credit: calcul.tvq });
  const t = ecrire(portee, { date: p.date, source: 'VE', reference: String(no), description: `${client.code} - ${client.nom}`, lignes: ecriture });
  d.prochainNo.factureCar++;
  const terme = p.terme || client.terme;
  const jours = d.termes.find((x) => x.code === terme)?.jours ?? 30;
  const facture: FactureCar = {
    no, client: client.code, date: p.date, dateDue: p.dateDue || ajouterJours(p.date, jours), periode: t.periode, terme, taxes,
    remarque: p.remarque ?? '', lignes, sousTotal: calcul.sousTotal, tps: calcul.tps, tvq: calcul.tvq, total: calcul.total,
    solde: calcul.total, statut: 'Ouverte', transaction: t.no,
  };
  d.facturesCar.push(facture);
  return facture;
}

export function annulerFactureCar(portee: Portee, p: { no: number }): FactureCar {
  const f = portee.d.facturesCar.find((x) => x.no === p.no);
  if (!f) throw erreur('INTROUVABLE');
  if (f.statut === 'Annulée') throw erreur('DEJA_ANNULE', `la facture ${f.no}`);
  if (f.solde !== f.total) throw erreur('FACTURE_ENCAISSEE', f.no);
  renverser(portee, f.transaction, `Annulation - facture ${f.no}`);
  f.statut = 'Annulée';
  f.solde = 0;
  return f;
}

export function encaisser(portee: Portee, p: { date: string; client: string; montant: number; factures: { no: number; montant: number }[] }) {
  const { d, session } = portee;
  exigerDate(p.date, 'Date');
  const client = d.clients.find((c) => c.code === p.client.trim().toUpperCase());
  if (!client) throw erreur('CLIENT_INCONNU', p.client);
  if (!estMontant(p.montant) || p.montant <= 0) throw erreur('ENCAISSEMENT_VIDE');
  const appliquees = p.factures.filter((x) => x.montant !== 0);
  let applique = 0;
  for (const a of appliquees) {
    const f = d.facturesCar.find((x) => x.no === a.no && x.client === client.code && x.statut === 'Ouverte');
    if (!f) throw erreur('INTROUVABLE');
    if (!Number.isInteger(a.montant) || a.montant < 0) throw erreur('MONTANT', a.no);
    if (a.montant > f.solde) throw erreur('ENCAISSEMENT_TROP', formater(a.montant), f.no, formater(f.solde));
    applique += a.montant;
  }
  if (applique > p.montant) throw erreur('ENCAISSEMENT_REPARTI', formater(applique), formater(p.montant));
  const lot = d.prochainNo.lot;
  const t = ecrire(portee, {
    date: p.date, source: 'EN', reference: `Lot ${lot}`, description: `Encaissement - ${client.nom}`,
    lignes: [
      { compte: CONTROLE.banque, description: client.nom, debit: p.montant, credit: 0 },
      { compte: CONTROLE.aRecevoir, description: client.nom, debit: 0, credit: p.montant },
    ],
  });
  d.prochainNo.lot++;
  for (const a of appliquees) {
    const f = d.facturesCar.find((x) => x.no === a.no)!;
    f.solde -= a.montant;
    if (f.solde === 0) f.statut = 'Encaissée';
  }
  const encaissement = {
    lot, date: p.date, periode: t.periode, client: client.code, montant: p.montant, factures: appliquees,
    annule: false, creePar: session.utilisateur, transaction: t.no,
  };
  d.encaissements.push(encaissement);
  return encaissement;
}

export function annulerEncaissement(portee: Portee, p: { lot: number }) {
  const { d } = portee;
  const e = d.encaissements.find((x) => x.lot === p.lot);
  if (!e) throw erreur('INTROUVABLE');
  if (e.annule) throw erreur('DEJA_ANNULE', `le lot ${e.lot}`);
  renverser(portee, e.transaction, `Annulation - lot ${e.lot}`);
  e.annule = true;
  for (const a of e.factures) {
    const f = d.facturesCar.find((x) => x.no === a.no)!;
    f.solde += a.montant;
    f.statut = 'Ouverte';
  }
  return e;
}
