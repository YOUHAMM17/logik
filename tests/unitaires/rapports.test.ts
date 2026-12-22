import { describe, expect, it } from 'vitest';
import { codeErreur, monter } from './aides.ts';

const criteres = { dePeriode: '2026-01', aPeriode: '2026-12' };
const dernier = <T>(l: T[]) => l.at(-1)!;

describe('rapports', () => {
  it('la balance de vérification balance', () => {
    const r = monter().appeler('rapports.produire', { rapport: 'balance', criteres });
    const [, , ouverture, debit, credit, fin] = dernier(r.lignes).valeurs;
    expect([ouverture, fin]).toEqual([0, 0]);
    expect(debit).toBe(credit);
  });

  it("le bilan s'équilibre", () => {
    const r = monter().appeler('rapports.produire', { rapport: 'bilan', criteres });
    const totalActif = r.lignes.find((l) => l.valeurs[1] === 'Total actif')!.valeurs[2];
    expect(dernier(r.lignes).valeurs[2]).toBe(totalActif);
  });

  it("l'analyse des comptes concorde avec la balance", () => {
    const m = monter();
    const c = { ...criteres, duCompte: '631000', auCompte: '631000' };
    const balance = m.appeler('rapports.produire', { rapport: 'balance', criteres: c }).lignes[0]!.valeurs;
    const analyse = dernier(m.appeler('rapports.produire', { rapport: 'analyseComptes', criteres: c }).lignes).valeurs;
    expect(analyse.slice(5)).toEqual(balance.slice(3));
  });

  it("l'âge des comptes à payer égale le compte de contrôle", () => {
    const m = monter();
    const age = dernier(m.appeler('rapports.produire', { rapport: 'agePayer', criteres }).lignes).valeurs.at(-1);
    const controle = m.appeler('rapports.produire', { rapport: 'balance', criteres: { ...criteres, duCompte: '212100', auCompte: '212100' } }).lignes[0]!.valeurs.at(-1) as number;
    expect(age).toBe(-controle);
  });

  it('refuse des périodes inversées', () => {
    expect(codeErreur(() => monter().appeler('rapports.produire', { rapport: 'balance', criteres: { dePeriode: '2026-05', aPeriode: '2026-04' } }))).toBe(9003);
  });
});

describe("comparaison d'environnements", () => {
  it('trouve les trois anomalies semées et la compensation', () => {
    const c = monter().appeler('comparaison.executer', { rapport: 'balance', criteres });
    expect(c.conforme).toBe(false);
    expect(c.compensations).toEqual([{ compte: '614000', nom: 'Téléphonie et Internet', transactions: 2 }]);
    expect(c.transactions.filter((t) => t.compte === '633000')).toMatchObject([{ genre: 'montant', acceptation: 125_000, test: 152_000, ecart: 27_000 }]);
    expect(c.transactions.filter((t) => t.compte === '615000')).toMatchObject([{ genre: 'absente_test', test: null }]);
    expect(c.colonnes.some((x) => x.compte === '614000')).toBe(false);
  });

  it('déclare conformes deux environnements identiques', () => {
    const m = monter();
    m.etat().environnements.test = structuredClone(m.etat().environnements.acceptation);
    const c = m.appeler('comparaison.executer', { rapport: 'etatResultats', criteres });
    expect(c).toMatchObject({ conforme: true, colonnes: [], transactions: [], compensations: [] });
    expect(c.valeursVerifiees).toBeGreaterThan(30);
  });
});
