import { codeUnique, expect, test } from '../aides/index.ts';

test('GL-01 Refuser une transaction non balancée', async ({ logik }) => {
  await logik.ouvrirEcran('Grand Livre', 'Transactions au GL');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Description :', codeUnique('Essai'));
  await fiche.remplir('Compte ligne 1', '612000');
  await fiche.remplir('Débit ligne 1', '100,00');
  await fiche.remplir('Compte ligne 2', '111100');
  await fiche.remplir('Crédit ligne 2', '90,00');

  const message = await fiche.enregistrerAvecAvertissement();
  expect(message).toContain('(9007)');
  expect(message).toContain('10,00');
  await fiche.abandonner();
});
