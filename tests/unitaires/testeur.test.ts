import { describe, expect, it } from 'vitest';
import { DEFAUTS, demandeEssai, FICHES_ESSAYABLES, verdictAttendu } from '../../moteur/ia/testeur.ts';
import type { Defaut } from '../../moteur/types.ts';
import { JOUR } from './aides.ts';

const preparer = (id: string, defaut: Defaut | null = null) => {
  const d = demandeEssai(FICHES_ESSAYABLES.find((f) => f.id === id)!, JOUR, defaut);
  return { d, faire: (nom: string, p: unknown) => d.outils.find((o) => o.name === nom)!.executer(p) };
};
const grosse = { fournisseur: 'BURE01', noFacture: 'ESS-1', montantAvantTaxes: 6_000, totalSaisi: 6_898.5 };

describe('testeur IA', () => {
  it('chaque défaut caché change vraiment la réponse de Logik', async () => {
    const tva = { fournisseur: 'BURE01', noFacture: 'ESS-1', montantAvantTaxes: 1_000, totalSaisi: 1_149.75 };
    expect(await preparer('CAP-03').faire('saisir_facture_fournisseur', tva)).toContain('TVQ 99,75');
    expect(await preparer('CAP-03', 'taxe').faire('saisir_facture_fournisseur', tva)).toMatch(/REFUSÉ.*\(9024\)/);

    expect(await preparer('CAP-04').faire('saisir_facture_fournisseur', { ...tva, totalSaisi: 1_194.75 })).toContain('(9024)');
    expect(await preparer('CAP-04', 'total').faire('saisir_facture_fournisseur', { ...tva, totalSaisi: 1_194.75 })).toContain('Facture inscrite');

    for (const [defaut, attendu] of [[null, '(9014)'], ['separation', 'statut À payer']] as const) {
      const { faire } = preparer('CAP-05', defaut);
      const no = Number(/no interne (\d+)/.exec(await faire('saisir_facture_fournisseur', grosse))![1]);
      expect(await faire('approuver_facture', { no })).toContain(attendu);
    }
    expect(await preparer('GL-06').faire('fermer_periode', { periode: '2026-12' })).toContain('(9013)');
    expect(await preparer('GL-06', 'periode').faire('fermer_periode', { periode: '2026-12' })).toContain('maintenant fermée');
  });

  it('un parcours complet laisse un journal exact et un constat', async () => {
    const { d, faire } = preparer('CAP-05');
    const no = Number(/no interne (\d+)/.exec(await faire('saisir_facture_fournisseur', grosse))![1]);
    await faire('approuver_facture', { no });
    await faire('changer_profil', { profil: 'gestion' });
    expect(await faire('approuver_facture', { no })).toContain('À payer');
    expect(d.fini!()).toBe(false);
    await faire('conclure', { verdict: 'réussi', attendu: 'a', obtenu: 'b' });
    expect(d.fini!()).toBe(true);
    const c = d.conclure('');
    expect(c).toMatchObject({ verdict: 'réussi' });
    expect(c.etapes.map((e) => e.accepte)).toEqual([true, false, true, true]);
  });

  it('arrête un modèle qui répète le même geste, sans fausser le journal', async () => {
    const { d, faire } = preparer('GL-01');
    const p = { description: 'x', lignes: [{ compte: '612000', debit: 100, credit: 0 }, { compte: '111100', debit: 0, credit: 90 }] };
    for (let i = 0; i < 2; i++) expect(await faire('inscrire_transaction', p)).toMatch(/^REFUSÉ/);
    expect(await faire('inscrire_transaction', p)).toMatch(/^Geste déjà fait.*9007/);
    expect(d.conclure('').etapes).toHaveLength(2);
  });

  it("sans constat, l'essai est non concluant", () => {
    expect(preparer('GL-01').d.conclure('Tout va bien !').verdict).toBe('non concluant');
  });

  it("ne révèle jamais le défaut au modèle", () => {
    for (const { cle, titre } of DEFAUTS) for (const f of FICHES_ESSAYABLES) {
      const [avec, sans] = [cle, null].map((x) => { const d = demandeEssai(f, JOUR, x as Defaut | null); return JSON.stringify([d.consigne, d.contenu, d.outils.map((o) => o.description)]); });
      expect(avec).toBe(sans);
      expect(avec).not.toContain(titre);
    }
  });

  it('le corrigé ne cite que des fiches exécutables', () => {
    for (const x of DEFAUTS) for (const f of x.fiches) {
      expect(FICHES_ESSAYABLES.map((y) => y.id)).toContain(f);
      expect(verdictAttendu(f, x.cle)).toBe('échoué');
    }
    expect(verdictAttendu('CAP-01', 'taxe')).toBe('réussi');
  });
});
