import { describe, expect, it } from 'vitest';
import { codeErreur, JOUR, monter } from './aides.ts';
import { MESSAGES } from '../../moteur/erreurs.ts';
import { calculerSoldes } from '../../moteur/rapports.ts';
import type { DonneesCompagnie } from '../../moteur/types.ts';

const total = (d: DonneesCompagnie, compte: string) => d.transactions.flatMap((t) => t.lignes).filter((l) => l.compte === compte).reduce((s, l) => s + l.debit - l.credit, 0);

/** Invariants comptables : doivent tenir après n'importe quelle suite d'opérations. */
function verifierInvariants(d: DonneesCompagnie) {
  for (const t of d.transactions) expect(t.lignes.reduce((s, l) => s + l.debit - l.credit, 0), `transaction ${t.no}`).toBe(0);
  expect(-total(d, '212100'), 'auxiliaire CAP = compte de contrôle').toBe(d.facturesCap.reduce((s, f) => s + f.solde, 0));
  const nonApplique = d.encaissements.filter((e) => !e.annule).reduce((s, e) => s + e.montant - e.factures.reduce((x, f) => x + f.montant, 0), 0);
  expect(total(d, '113200'), 'auxiliaire CAR = compte de contrôle').toBe(d.facturesCar.reduce((s, f) => s + f.solde, 0) - nonApplique);
}

const facture = (plus = {}) => ({
  fournisseur: 'PLOM01', noFacture: 'T-1', date: JOUR, montantTotal: 114_975, lignes: [{ compte: '632000', commentaire: 'Essai', taxable: true, montant: 100_000 }], ...plus,
});

describe('données de départ', () => {
  it.each(['2026-12-15', '2027-01-02', '2027-04-06', '2028-02-29'])('sont équilibrées au %s', (jour) => {
    const m = monter({ jour });
    verifierInvariants(m.donnees());
    expect(m.donnees().transactions.every((t) => t.date <= jour)).toBe(true);
    const soldes = calculerSoldes(m.donnees(), { dePeriode: `${jour.slice(0, 4)}-01`, aPeriode: jour.slice(0, 7) });
    expect(soldes.reduce((s, x) => s + x.ouverture, 0)).toBe(0);
    expect(soldes.reduce((s, x) => s + x.fin, 0)).toBe(0);
  });

  it('sont identiques à chaque semis', () => {
    expect(monter().donnees()).toEqual(monter().donnees());
  });
});

describe('grand livre', () => {
  const lignes = [{ compte: '612000', description: 'a', debit: 5_000, credit: 0 }, { compte: '111100', description: 'a', debit: 0, credit: 5_000 }];

  it('inscrit une transaction balancée et la renverse', () => {
    const m = monter();
    const avant = total(m.donnees(), '612000');
    const t = m.appeler('transactions.enregistrer', { date: JOUR, description: 'Essai', lignes });
    expect(total(m.donnees(), '612000')).toBe(avant + 5_000);
    m.appeler('transactions.annuler', { no: t.no });
    expect(total(m.donnees(), '612000')).toBe(avant);
    expect(codeErreur(() => m.appeler('transactions.annuler', { no: t.no }))).toBe(9042);
  });

  it.each([
    ['non balancée', { lignes: [lignes[0]!, { ...lignes[1]!, credit: 4_999 }] }, 9007],
    ['une seule ligne', { lignes: [lignes[0]!] }, 9008],
    ['débit et crédit sur la même ligne', { lignes: [{ ...lignes[0]!, credit: 1 }, lignes[1]!] }, 9009],
    ['compte inconnu', { lignes: [{ ...lignes[0]!, compte: '999999' }, lignes[1]!] }, 9005],
    ['compte inactif', { lignes: [{ ...lignes[0]!, compte: '635000' }, lignes[1]!] }, 9006],
    ['période fermée', { date: '2026-03-10' }, 9004],
    ['date impossible', { date: '2026-02-30' }, 9003],
    ['description vide', { description: ' ' }, 9001],
  ])('refuse : %s', (_nom, modification, code) => {
    const m = monter();
    const avant = structuredClone(m.donnees());
    expect(codeErreur(() => m.appeler('transactions.enregistrer', { date: JOUR, description: 'Essai', lignes, ...modification }))).toBe(code);
    expect(m.donnees()).toEqual(avant);
  });

  it('protège les comptes de contrôle et les comptes mouvementés', () => {
    const m = monter();
    const c = m.appeler('comptes.obtenir', { code: '212100' });
    expect(codeErreur(() => m.appeler('comptes.enregistrer', { creation: false, compte: { ...c, actif: false } }))).toBe(9010);
    expect(codeErreur(() => m.appeler('comptes.detruire', { code: '519000' }))).toBe(9011);
  });
});

describe('comptes à payer', () => {
  it('inscrit, paie, annule le paiement puis la facture', () => {
    const m = monter();
    const f = m.appeler('facturesCap.enregistrer', facture());
    expect(f).toMatchObject({ tps: 5_000, tvq: 9_975, total: 114_975, solde: 114_975, statut: 'À payer' });
    verifierInvariants(m.donnees());
    const [paiement] = m.appeler('decaissements.payer', { date: JOUR, factures: [f.no] });
    expect(codeErreur(() => m.appeler('facturesCap.annuler', { no: f.no }))).toBe(9026);
    m.appeler('decaissements.annuler', { no: paiement!.no });
    m.appeler('facturesCap.annuler', { no: f.no });
    expect(m.appeler('facturesCap.obtenir', { no: f.no }).facture.statut).toBe('Annulée');
    verifierInvariants(m.donnees());
  });

  it('impute la moitié des taxes à la dépense quand elles sont partiellement récupérables', () => {
    const m = monter();
    const f = m.appeler('facturesCap.enregistrer', facture());
    const { ecriture } = m.appeler('facturesCap.obtenir', { no: f.no });
    expect(ecriture.lignes.map((l) => [l.compte, l.debit, l.credit])).toEqual([
      ['632000', 107_487, 0], ['113250', 2_500, 0], ['113260', 4_988, 0], ['212100', 0, 114_975],
    ]);
  });

  it.each([
    ['total erroné', { montantTotal: 114_976 }, 9024],
    ['fournisseur vide', { fournisseur: '' }, 9001],
    ['fournisseur inconnu', { fournisseur: 'XXX' }, 9020],
    ['fournisseur inactif', { fournisseur: 'PEIN01' }, 9021],
    ['aucune ligne', { lignes: [] }, 9025],
    ['imputation à la banque', { lignes: [{ compte: '111100', commentaire: '', taxable: true, montant: 100_000 }] }, 9028],
  ])('refuse : %s', (_nom, modification, code) => {
    const m = monter();
    expect(codeErreur(() => m.appeler('facturesCap.enregistrer', facture(modification)))).toBe(code);
  });

  it('refuse un doublon, sauf si la première facture est annulée', () => {
    const m = monter();
    const f = m.appeler('facturesCap.enregistrer', facture());
    expect(codeErreur(() => m.appeler('facturesCap.enregistrer', facture({ noFacture: 't-1' })))).toBe(9023);
    m.appeler('facturesCap.annuler', { no: f.no });
    expect(codeErreur(() => m.appeler('facturesCap.enregistrer', facture()))).toBeNull();
  });

  it('valide la fiche fournisseur', () => {
    const m = monter();
    const base = m.appeler('fournisseurs.obtenir', { code: 'PLOM01' });
    const creer = (plus: object) => codeErreur(() => m.appeler('fournisseurs.enregistrer', { creation: true, fournisseur: { ...base, code: 'NEUF', ...plus } }));
    expect(creer({ code: '' })).toBe(9001);
    expect(creer({ code: 'PLOM01' })).toBe(9002);
    expect(creer({ noTps: '12' })).toBe(9030);
    expect(creer({ noTvq: '12' })).toBe(9031);
    expect(creer({ neq: '9912345678' })).toBe(9032);
    expect(creer({ courriel: 'abc' })).toBe(9033);
    expect(creer({ noTps: '123456789 RT 0001', noTvq: '1234567890 TQ 0001', neq: '1112345678' })).toBeNull();
    expect(codeErreur(() => m.appeler('fournisseurs.detruire', { code: 'PLOM01' }))).toBe(9022);
    expect(codeErreur(() => m.appeler('fournisseurs.detruire', { code: 'NEUF' }))).toBeNull();
  });
});

describe('comptes à recevoir', () => {
  it('facture, encaisse en deux temps, puis annule', () => {
    const m = monter();
    const f = m.appeler('facturesCar.enregistrer', { client: 'SALLE1', date: JOUR, lignes: [{ compte: '512000', commentaire: 'Salle', taxable: true, quantite: 2, prix: 5_000 }] });
    expect(f.total).toBe(11_498);
    const e = m.appeler('encaissements.enregistrer', { date: JOUR, client: 'SALLE1', montant: 5_000, factures: [{ no: f.no, montant: 5_000 }] });
    expect(m.appeler('facturesCar.obtenir', { no: f.no }).solde).toBe(6_498);
    expect(codeErreur(() => m.appeler('encaissements.enregistrer', { date: JOUR, client: 'SALLE1', montant: 9_000, factures: [{ no: f.no, montant: 9_000 }] }))).toBe(9053);
    expect(codeErreur(() => m.appeler('encaissements.enregistrer', { date: JOUR, client: 'SALLE1', montant: 100, factures: [{ no: f.no, montant: 200 }] }))).toBe(9055);
    expect(codeErreur(() => m.appeler('facturesCar.annuler', { no: f.no }))).toBe(9056);
    m.appeler('encaissements.annuler', { lot: e.lot });
    m.appeler('facturesCar.annuler', { no: f.no });
    verifierInvariants(m.donnees());
  });

  it('accepte un encaissement non distribué et le signale dans la grille', () => {
    const m = monter();
    const e = m.appeler('encaissements.enregistrer', { date: JOUR, client: 'SALLE1', montant: 5_000, factures: [] });
    const ligne = m.appeler('grille.lire', { grille: 'encaissements' }).lignes.find((l) => l.cle === String(e.lot));
    expect(ligne).toMatchObject({ alerte: true, valeurs: { distribue: 'Non' } });
    verifierInvariants(m.donnees());
  });
});

describe('accès et sessions', () => {
  it("refuse un écran restreint, même en appelant le moteur directement", () => {
    const m = monter({ utilisateur: 'commis' });
    expect(codeErreur(() => m.appeler('grille.lire', { grille: 'utilisateurs' }))).toBe(9403);
    expect(codeErreur(() => m.appeler('decaissements.payer', { date: JOUR, factures: [501] }))).toBe(9403);
    expect(codeErreur(() => m.appeler('grille.lire', { grille: 'clients' }))).toBeNull();
  });

  it('expire les sessions', () => {
    const m = monter();
    m.avancer(13 * 60 * 60 * 1000);
    expect(codeErreur(() => m.appeler('session.contexte', {}))).toBe(9401);
  });

  it('empêche un utilisateur de modifier son propre accès', () => {
    expect(codeErreur(() => monter().appeler('utilisateurs.enregistrer', { code: 'demo', actif: false, restrictions: [] }))).toBe(9070);
  });

  it('refuse une action inconnue ou héritée du prototype', () => {
    const m = monter();
    expect(codeErreur(() => m.appeler('constructor' as never, {} as never))).toBe(9060);
  });
});

describe('grilles', () => {
  it('trie les montants comme des nombres et filtre sans accents', () => {
    const m = monter();
    const g = m.appeler('grille.lire', { grille: 'facturesCap', tri: { champ: 'total', sens: 'desc' } });
    const totaux = g.lignes.map((l) => l.valeurs.total as number);
    expect(totaux).toEqual([...totaux].sort((a, b) => b - a));
    expect(m.appeler('grille.lire', { grille: 'fournisseurs', filtres: [{ champ: 'nom', operateur: 'CONTIENT', valeur: 'energie' }] }).lignes.map((l) => l.cle)).toEqual(['ELEC01']);
  });

  it('sépare actifs et inactifs', () => {
    const m = monter();
    const n = (statut: 'actif' | 'inactif' | 'tous') => m.appeler('grille.lire', { grille: 'fournisseurs', statut }).lignes.length;
    expect(n('actif') + n('inactif')).toBe(n('tous'));
    expect(n('inactif')).toBe(1);
  });
});

it('chaque message porte un numéro unique', () => {
  const codes = Object.values(MESSAGES).map(([c]) => c);
  expect(new Set(codes).size).toBe(codes.length);
});
