import { describe, expect, it } from 'vitest';
import { codeErreur, monter } from './aides.ts';
import { completerReglement, rapprocherLocalement, verifierReglement } from '../../moteur/ia/banque.ts';

const demarrer = () => {
  const m = monter();
  const csv = m.appeler('conciliation.lire', {}).exemple!;
  return { m, csv, lire: () => m.appeler('conciliation.lire', {}), importer: (texte = csv) => m.appeler('conciliation.importer', { csv: texte }) };
};

describe('conciliation bancaire', () => {
  it('apparie seul ce qui est certain et propose le dépôt groupé', () => {
    const { importer, lire } = demarrer();
    const { exacts } = importer();
    const v = lire();
    expect(v.releve!.periode).toBe('2026-11');
    expect(exacts).toBe(v.releve!.lignes.length - 4);
    expect(v.groupes).toHaveLength(1);
    const somme = v.etat!.circulation.filter((c) => v.groupes[0]!.transactions.includes(c.no)).reduce((s, c) => s + c.montant, 0);
    expect(somme).toBe(v.releve!.lignes.find((l) => l.no === v.groupes[0]!.ligne)!.montant);
  });

  it("mène l'écart à zéro, laisse un paiement en circulation et garde le grand livre juste", () => {
    const { m, importer, lire } = demarrer();
    importer();
    expect(codeErreur(() => m.appeler('conciliation.conclure', {}))).toBe(9078);
    const v = lire();
    m.appeler('conciliation.regler', { ...v.groupes[0]!, compte: null });
    const { propositions } = rapprocherLocalement(v.pourIA!);
    const [achat, interets, frais] = propositions;
    expect(achat).toMatchObject({ action: 'examiner' });
    expect(interets).toMatchObject({ action: 'ecart', compte: '519000' });
    expect(frais).toMatchObject({ action: 'ecriture', compte: '616000' });
    for (const p of [interets!, frais!, { ...achat!, compte: '612000' }]) m.appeler('conciliation.regler', p);
    const fin = lire();
    expect(fin.etat).toMatchObject({ ecart: 0, restantes: 0 });
    expect(fin.etat!.circulation).toHaveLength(1);
    expect(fin.etat!.circulation[0]!.montant).toBeLessThan(0);
    const r = m.appeler('conciliation.conclure', {});
    expect(r.concilie).toMatchObject({ par: 'demo' });
    expect(lire()).toMatchObject({ releve: null, prochaine: null, concilies: [{ periode: '2026-11' }] });
    const ajoutees = m.donnees().transactions.filter((t) => t.reference.startsWith('REL-1-'));
    expect(ajoutees).toHaveLength(3);
    for (const t of ajoutees) expect(t.lignes.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
    expect(m.appeler('periodes.controler', { periode: '2026-11' }).find((c) => c.titre === 'Banque conciliée')!.ok).toBe(true);
    expect(m.donnees().audit[0]).toMatchObject({ nature: 'conciliation', pgm: '10.20.210' });
  });

  it('refuse un relevé tronqué, modifié, ou qui mêle deux mois', () => {
    const { csv, importer } = demarrer();
    const lignes = csv.split('\n');
    expect(codeErreur(() => importer(lignes.toSpliced(5, 1).join('\n')))).toBe(9062);
    expect(codeErreur(() => importer(csv.replace('8 441,58', '8 441,85').replace('8\u00a0441,58', '8 441,85')))).toBe(9062);
    expect(codeErreur(() => importer('bonjour'))).toBe(9061);
    expect(codeErreur(() => importer(csv.replace(/2026-11-30/, '2026-12-01')))).toBe(9063);
    importer();
    expect(codeErreur(() => importer())).toBe(9065);
  });

  it("refuse un écart sans compte, un compte tenu par un auxiliaire et une transaction déjà prise", () => {
    const { m, importer, lire } = demarrer();
    importer();
    const v = lire();
    const frais = v.releve!.lignes.at(-1)!.no;
    const prise = v.releve!.lignes.find((l) => l.mode === 'exact')!;
    expect(codeErreur(() => m.appeler('conciliation.regler', { ligne: frais, transactions: [], compte: null }))).toBe(9069);
    expect(codeErreur(() => m.appeler('conciliation.regler', { ligne: frais, transactions: [], compte: '212100' }))).toBe(9076);
    expect(codeErreur(() => m.appeler('conciliation.regler', { ligne: frais, transactions: prise.transactions, compte: '616000' }))).toBe(9068);
    m.appeler('conciliation.detacher', { ligne: prise.no });
    expect(lire().etat!.circulation.map((c) => c.no)).toContain(prise.transactions[0]);
    m.appeler('conciliation.regler', { ligne: frais, transactions: [], compte: '616000' });
    expect(codeErreur(() => m.appeler('conciliation.detacher', { ligne: frais }))).toBe(9077);
  });

  it("une écriture et son renversement ne restent pas en circulation", () => {
    const { m, importer, lire } = demarrer();
    importer();
    const t = m.appeler('transactions.enregistrer', { date: '2026-11-20', reference: '', description: 'Erreur', lignes: [{ compte: '612000', description: '', debit: 100, credit: 0 }, { compte: '111100', description: '', debit: 0, credit: 100 }] } as never) as { no: number };
    expect(lire().etat!.circulation.map((c) => c.no)).toContain(t.no);
    // Le renversement porte la date du jour, en décembre : au 30 novembre, l'écriture compte encore.
    m.appeler('transactions.annuler', { no: t.no } as never);
    expect(lire().etat!.circulation.map((c) => c.no)).toContain(t.no);
  });

  it("contrôle l'arithmétique d'une proposition de l'IA, pas son discours", () => {
    const { importer, lire } = demarrer();
    importer();
    const e = lire().pourIA!;
    const ligne = e.lignes.find((l) => l.description.startsWith('INTERETS'))!.no;
    const t = e.circulation.find((c) => c.description.startsWith('Intérêts'))!.no;
    const p = { ligne, transactions: [t], compte: null, explication: 'Certain à 100 %.' };
    expect(verifierReglement(e, { ...p, action: 'apparier' })).toMatchObject({ ok: false, ecart: -3_600 });
    expect(verifierReglement(e, { ...p, action: 'ecart', compte: '519000' }).ok).toBe(true);
    expect(verifierReglement(e, { ...p, action: 'ecart', compte: '111100' }).ok).toBe(false);
    expect(completerReglement(e, { ...p, action: 'ecart' }).compte).toBe('519000');
    // Aucun compte permis de l'autre côté : le code ne devine pas.
    expect(completerReglement(e, { ...p, action: 'ecart', transactions: [999_999] }).compte).toBeNull();
    expect(verifierReglement(e, { ...p, action: 'apparier', transactions: [999_999] }).ok).toBe(false);
  });
});
