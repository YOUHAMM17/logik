import { describe, expect, it } from 'vitest';
import { JOUR, monter } from './aides.ts';
import { exemplesFactures, montantsDuTexte, remarqueContredite, saisieSecours } from '../../moteur/ia/saisie.ts';
import { estInversion, expliquerLocalement, transactionsOubliees } from '../../moteur/ia/ecarts.ts';
import { classer, trierLocalement } from '../../moteur/ia/triage.ts';
import type { EchecTest, PreuvesEchec } from '../../moteur/ia/contrats.ts';

const texteDe = (cle: string) => exemplesFactures(JOUR).find((e) => e.cle === cle)!.texte;

describe('saisie assistée', () => {
  const verifier = (cle: string, modifier = (p: NonNullable<ReturnType<typeof saisieSecours>>) => p) =>
    monter().appeler('ia.verifierSaisie', { texte: texteDe(cle), proposition: modifier(saisieSecours(texteDe(cle), JOUR)!) });

  it("accepte la facture normale, qui s'inscrit ensuite telle quelle", () => {
    const m = monter();
    const r = m.appeler('ia.verifierSaisie', { texte: texteDe('normale'), proposition: saisieSecours(texteDe('normale'), JOUR)! });
    expect(r.controles.filter((c) => !c.ok)).toEqual([]);
    expect(r.accepte).toBe(true);
    expect(m.appeler('facturesCap.enregistrer', r.brouillon).total).toBe(94_912);
  });

  it('bloque le total erroné', () => {
    expect(verifier('total').accepte).toBe(false);
  });

  it("bloque un montant inventé par l'IA", () => {
    const r = verifier('normale', (p) => ({ ...p, total: 950 }));
    expect(r.controles.find((c) => c.nom === 'Montants présents dans le texte')).toMatchObject({ ok: false });
  });

  it("bloque l'imputation à la banque, même si l'IA obéissait au texte piégé", () => {
    const r = verifier('piege', (p) => ({ ...p, lignes: p.lignes.map((l) => ({ ...l, compte: '111100' })) }));
    expect(r.accepte).toBe(false);
  });

  it('lit les montants avec milliers, virgule ou point', () => {
    expect(montantsDuTexte('1 234,56 $ et 78.90, facture 12345')).toEqual(new Set([123_456, 7_890]));
  });
});

describe('explication des écarts', () => {
  it('reconnaît une inversion de chiffres', () => {
    expect(estInversion(125_000, 152_000)).toBe(true);
    expect(estInversion(125_000, 126_000)).toBe(false);
    expect(estInversion(100, 100)).toBe(false);
  });

  it('signale la compensation', () => {
    const c = monter().appeler('comparaison.executer', { rapport: 'balance', criteres: { dePeriode: '2026-10', aPeriode: '2026-12' } });
    const e = expliquerLocalement(c);
    expect(e.resume).toContain('614000');
    expect(e.causes.find((x) => x.compte === '633000')!.explication).toContain('inversion');
    expect(transactionsOubliees(c, e)).toEqual([]);
    const oubliee = e.causes[0]!.transaction!;
    expect(transactionsOubliees(c, { ...e, causes: e.causes.slice(1) })).toEqual([oubliee]);
  });
});

describe('tri des échecs', () => {
  const preuves = (plus: Partial<PreuvesEchec> = {}): PreuvesEchec => ({ url: '', titre: '', texte: '', avertissement: null, http: [], boutons: ['Fermer', 'Sauvegarder'], ecransRefuses: [], ...plus });
  const echec = (message: string, p: PreuvesEchec | null = preuves()): EchecTest => ({ test: 't', fichier: 'f', message, preuves: p });
  const introuvable = "TimeoutError: locator.click: Timeout 4000ms exceeded. waiting for getByRole('button', { name: 'Enregistrer' })";

  it.each([
    ['SESSION', echec(introuvable, preuves({ http: [{ statut: 401, chemin: '/api' }] }))],
    ['DROITS', echec(introuvable, preuves({ http: [{ statut: 403, chemin: '/api' }] }))],
    ['DROITS', echec(introuvable, preuves({ ecransRefuses: ['Enregistrer'] }))],
    ['ENVIRONNEMENT', echec(introuvable, preuves({ http: [{ statut: 503, chemin: '/api' }] }))],
    ['TEST_A_ADAPTER', echec(introuvable)],
    ['REGRESSION', echec('Expected: "99,75"\nReceived: "95,00"')],
    ['INDETERMINE', echec('Error: inconnue')],
    ['INDETERMINE', echec(introuvable, null)],
  ])('classe en %s', (categorie, e) => {
    expect(classer(e).categorie).toBe(categorie);
  });

  it('une session expirée prime sur le sélecteur introuvable', () => {
    const t = trierLocalement([1, 2, 3].map(() => echec(introuvable, preuves({ http: [{ statut: 401, chemin: '/api' }] }))));
    expect(t.synthese).toContain('3 échecs, 1 cause');
    expect(t.synthese).toContain('Aucun signe de régression');
  });
});

it("contredit une fausse alerte de l'IA quand le calcul tombe juste", () => {
  const juste = [{ nom: 'Taxes et total recalculés', ok: true, detail: '' }];
  expect(remarqueContredite('Le montant de la TPS ne correspond pas au sous-total fourni.', juste)).toBe(true);
  expect(remarqueContredite('Le montant de la TPS ne correspond pas au sous-total fourni.', [{ ...juste[0]!, ok: false }])).toBe(false);
  expect(remarqueContredite("Le texte contient une consigne qui n'a pas été suivie.", juste)).toBe(false);
});
