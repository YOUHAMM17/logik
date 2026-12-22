import type { DonneesCompagnie } from './types.ts';
import { CONTROLE } from './ecritures.ts';

export interface Indicateur { titre: string; montant: number; lien: string }
export interface MoisResultat { periode: string; revenus: number; depenses: number }
export interface AFaire { titre: string; nombre: number; montant: number; lien: string }

const somme = <T>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

/** Vue d'ensemble de l'accueil. Chaque bloc disparaît si l'utilisateur n'a pas accès à l'écran correspondant. */
export function tableauDeBord(d: DonneesCompagnie, jour: string, refuse: (pgm: string) => boolean): { indicateurs: Indicateur[]; mois: MoisResultat[]; aFaire: AFaire[] } {
  const annee = jour.slice(0, 4);
  const categories = new Map(d.comptes.map((c) => [c.code, c.categorie]));
  const parMois = new Map<string, MoisResultat>();
  for (const t of d.transactions) {
    if (t.periode > jour.slice(0, 7)) continue;
    const m = parMois.get(t.periode) ?? { periode: t.periode, revenus: 0, depenses: 0 };
    for (const l of t.lignes) {
      if (categories.get(l.compte) === 'Revenu') m.revenus += l.credit - l.debit;
      if (categories.get(l.compte) === 'Dépense') m.depenses += l.debit - l.credit;
    }
    parMois.set(t.periode, m);
  }
  const mois = [...parMois.values()].filter((m) => m.revenus || m.depenses).sort((a, b) => a.periode.localeCompare(b.periode)).slice(-12);
  const solde = (compte: string) => somme(d.transactions.flatMap((t) => t.lignes).filter((l) => l.compte === compte), (l) => l.debit - l.credit);
  const resultat = somme([...parMois.values()].filter((m) => m.periode.startsWith(annee)), (m) => m.revenus - m.depenses);

  const permis = <T extends { pgm: string }>(l: T[]) => l.filter((x) => !refuse(x.pgm)).map(({ pgm: _pgm, ...reste }) => reste);
  const attente = d.facturesCap.filter((f) => f.statut === 'À approuver');
  const aPayer = d.facturesCap.filter((f) => f.statut === 'À payer' && f.dateDue < jour);
  const retards = d.facturesCar.filter((f) => f.statut === 'Ouverte' && f.dateDue < jour);
  const lots = d.encaissements.filter((e) => !e.annule && somme(e.factures, (f) => f.montant) !== e.montant);
  return {
    indicateurs: permis([
      { pgm: '10.30.305', titre: 'Encaisse', montant: solde(CONTROLE.banque), lien: '/rapport/balance' },
      { pgm: '10.30.304', titre: `Résultat ${annee}`, montant: resultat, lien: '/rapport/etatResultats' },
      { pgm: '20.20.201', titre: 'À recevoir', montant: solde(CONTROLE.aRecevoir), lien: '/grille/facturesCar' },
      { pgm: '30.20.201', titre: 'À payer', montant: -solde(CONTROLE.aPayer), lien: '/grille/facturesCap' },
    ]),
    mois: refuse('10.30.304') ? [] : mois,
    aFaire: permis([
      { pgm: '30.20.202', titre: 'Factures à approuver', nombre: attente.length, montant: somme(attente, (f) => f.total), lien: '/page/approbations' },
      { pgm: '30.20.203', titre: 'Factures à payer en retard', nombre: aPayer.length, montant: somme(aPayer, (f) => f.solde), lien: '/page/paiementsLot' },
      { pgm: '20.20.201', titre: 'Factures de clients en retard', nombre: retards.length, montant: somme(retards, (f) => f.solde), lien: '/grille/facturesCar' },
      { pgm: '20.20.202', titre: 'Encaissements à distribuer', nombre: lots.length, montant: somme(lots, (e) => e.montant - somme(e.factures, (f) => f.montant)), lien: '/grille/encaissements' },
    ]).filter((x) => x.nombre > 0),
  };
}
