import { describe, expect, it } from 'vitest';
import { codeErreur, JOUR, monter } from './aides.ts';
import { lireMontant } from '../../moteur/montants.ts';
import { semer } from '../../moteur/index.ts';
import { executer, ouvrirSession } from '../../moteur/index.ts';
import type { Contexte } from '../../moteur/types.ts';

/** Défauts trouvés par une relecture indépendante. Chaque test échouait avant la correction. */
const an = { dePeriode: '2026-01', aPeriode: '2026-12' };
const jg = (compte: string, montant: number, contre = '111100') => ({
  date: JOUR, description: 'Essai', lignes: [{ compte, description: '', debit: montant, credit: 0 }, { compte: contre, description: '', debit: 0, credit: montant }],
});
type M = ReturnType<typeof monter>;
const rapport = (m: M, cle: string, criteres = an) => m.appeler('rapports.produire', { rapport: cle, criteres }).lignes;
const controle = (m: M, compte: string, c = an) => rapport(m, 'balance', { ...c, duCompte: compte, auCompte: compte } as typeof an)[0]!.valeurs as number[];

it("refuse d'écrire si la compagnie affichée n'est plus celle de la session", () => {
  const ctx: Contexte = { aujourdhui: JOUR, maintenant: 1, pannes: new Set(), nouveauJeton: () => 'j' };
  const etat = semer(ctx);
  ouvrirSession(etat, ctx, { utilisateur: 'demo', environnement: 'acceptation', compagnie: 'riviere' });
  const ecrire = (affichee: string) => codeErreur(() => executer(etat, ctx, 'transactions.enregistrer', jg('612000', 100), 'j', affichee));
  expect(ecrire('acceptation/erables')).toBe(9402);
  expect(ecrire('test/riviere')).toBe(9402);
  expect(ecrire('acceptation/riviere')).toBeNull();
});

it("voit un compte qui n'existe que dans un environnement", () => {
  const m = monter({ environnement: 'test' });
  m.appeler('comptes.enregistrer', { creation: true, compte: { code: '699000', nom: 'Oublié', categorie: 'Dépense', groupe: 'Administration', actif: true } });
  m.appeler('transactions.enregistrer', jg('699000', 5_000_000));
  const c = m.appeler('comparaison.executer', { rapport: 'etatResultats', criteres: an });
  expect(c.colonnes.filter((x) => x.compte === '699000')).toMatchObject([{ colonne: 'Cumulatif', acceptation: 0, test: 5_000_000 }, { colonne: 'Disponible' }]);
  expect(c.transactions.some((x) => x.compte === '699000' && x.genre === 'absente_acceptation')).toBe(true);
});

describe('montants', () => {
  it('lit la notation anglaise sans ambiguïté', () => {
    expect(lireMontant('250,000.00')).toBe(25_000_000);
    expect(lireMontant('1,250.00')).toBe(125_000);
  });
  it('refuse un montant démesuré, à la lecture comme au moteur', () => {
    expect(lireMontant('99999999999999999,99')).toBeNull();
    expect(codeErreur(() => monter().appeler('transactions.enregistrer', jg('612000', 9_999_999_999_999)))).toBe(9027);
  });
  it('refuse une transaction à zéro', () => {
    expect(codeErreur(() => monter().appeler('transactions.enregistrer', jg('612000', 0)))).toBe(9027);
  });
});

it.each(['balance', 'etatResultats', 'bilan', 'analyseComptes'])('%s refuse une plage à cheval sur deux exercices', (cle) => {
  expect(codeErreur(() => rapport(monter({ jour: '2027-04-15' }), cle, { dePeriode: '2026-12', aPeriode: '2027-04' }))).toBe(9035);
});

describe('les auxiliaires concordent avec le grand livre', () => {
  it("une annulation paraît dans son propre mois, sans changer le mois d'origine", () => {
    const m = monter();
    const facture = m.donnees().facturesCap.find((f) => f.statut === 'À payer' && f.periode === '2026-10')!;
    const total = (mois: string) => rapport(m, 'journalAchats', { dePeriode: mois, aPeriode: mois }).at(-1)!.valeurs[6] as number;
    const [octobre, decembre] = [total('2026-10'), total('2026-12')];
    m.appeler('facturesCap.annuler', { no: facture.no });
    expect(total('2026-10')).toBe(octobre);
    expect(total('2026-12')).toBe(decembre - facture.total);
  });

  it("l'âge des comptes à recevoir tient compte de l'argent non distribué", () => {
    const m = monter();
    m.appeler('encaissements.enregistrer', { date: JOUR, client: 'SALLE1', montant: 50_000, factures: [] });
    expect(rapport(m, 'ageRecevoir').at(-1)!.valeurs.at(-1)).toBe(controle(m, '113200').at(-1));
  });

  it.each(['212100', '113200'])('le compte %s refuse une écriture manuelle', (compte) => {
    expect(codeErreur(() => monter().appeler('transactions.enregistrer', jg(compte, 12_345)))).toBe(9012);
  });
});

it('filtre un montant tel qu\'il est affiché', () => {
  const m = monter();
  const total = m.donnees().facturesCap.find((f) => f.total > 400_000 && f.total < 500_000)!.total;
  const texte = `${Math.floor(total / 100_000)}\u00a0${String(Math.floor(total / 100) % 1000).padStart(3, '0')},${String(total % 100).padStart(2, '0')}`;
  for (const operateur of ['CONTIENT', '=', 'COMMENCE PAR'] as const) {
    expect(m.appeler('grille.lire', { grille: 'facturesCap', filtres: [{ champ: 'total', operateur, valeur: texte }] }).lignes.length, operateur).toBeGreaterThan(0);
  }
});

it('fermer deux fois une période la laisse fermée', () => {
  const m = monter();
  for (let i = 0; i < 2; i++) m.appeler('periodes.definir', { annee: 2026, mois: 12, ouverte: false });
  expect(m.donnees().periodes.find((p) => p.annee === 2026 && p.mois === 12)!.ouverte).toBe(false);
});
