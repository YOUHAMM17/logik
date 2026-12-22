import { codeUnique, expect, test } from '../aides/index.ts';

test('CAP-02 Refuser un numéro de TPS invalide', async ({ logik }) => {
  const code = codeUnique('F');

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', `Essai TPS ${code}`);
  await fiche.remplir('TPS :', '123');
  expect(await fiche.enregistrerAvecAvertissement()).toContain('(9030)');
  await fiche.abandonner();

  await logik.rechercher('Nom', code);
  await expect(logik.ligne(code)).toHaveCount(0);
});
