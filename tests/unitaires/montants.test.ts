import { describe, expect, it } from 'vitest';
import { calculerFacture, formater, lireMontant } from '../../moteur/montants.ts';

describe('montants', () => {
  it('formate à la canadienne-française', () => {
    expect(formater(123_456_789)).toBe('1\u00a0234\u00a0567,89');
    expect(formater(-5)).toBe('-0,05');
    expect(formater(0)).toBe('0,00');
  });

  it.each([['1 234,56', 123_456], ['1234.5', 123_450], ['12 $', 1_200], ['-3,10', -310], ['abc', null], ['1,234', null], ['', null]])('lit « %s »', (texte, attendu) => {
    expect(lireMontant(texte)).toBe(attendu);
  });
});

describe('taxes', () => {
  it('calcule TPS et TVQ sur la même base', () => {
    expect(calculerFacture([{ montant: 82_550, taxable: true }], 'COMPLETE')).toMatchObject({ tps: 4_128, tvq: 8_234, total: 94_912 });
  });

  it('ignore les lignes non taxables', () => {
    expect(calculerFacture([{ montant: 10_000, taxable: true }, { montant: 5_000, taxable: false }], 'COMPLETE')).toMatchObject({ tps: 500, tvq: 998, total: 16_498 });
  });

  it('ne taxe rien sans groupe de taxes', () => {
    expect(calculerFacture([{ montant: 10_000, taxable: true }], 'AUCUNE')).toMatchObject({ tps: 0, tvq: 0, total: 10_000, imputations: [10_000] });
  });

  it("répartit la part non récupérable sans perdre un cent, quelle que soit la facture", () => {
    let graine = 7;
    const hasard = () => { graine = (graine * 48_271) % 2_147_483_647; return graine; };
    for (let essai = 0; essai < 2_000; essai++) {
      const lignes = Array.from({ length: 1 + (hasard() % 6) }, () => ({ montant: 1 + (hasard() % 500_000), taxable: hasard() % 4 !== 0 }));
      const c = calculerFacture(lignes, 'PARTIELLE');
      const imputations = c.imputations.reduce((a, b) => a + b, 0);
      expect(imputations + c.tpsRecuperable + c.tvqRecuperable).toBe(c.total);
    }
  });
});
