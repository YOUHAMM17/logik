import { codeUnique, expect, test } from '../aides/index.ts';

test('Une facture fournisseur calcule la TPS et la TVQ', async ({ logik }) => {
  const numero = codeUnique('FA-');
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Fournisseur :', 'PLOM01');
  await fiche.remplir('No facture :', numero);
  await fiche.remplir('Montant ligne 1', '1000');
  await fiche.remplir('Montant total :', '1149,75');
  await expect(fiche.page.locator('[data-champ="tvq"]')).toHaveText('99,75');
  await fiche.enregistrer();

  await logik.rechercher('No facture', numero);
  await expect(logik.ligne(numero)).toContainText('1\u00a0149,75');
});

test('Le total de la facture est contrôlé', async ({ logik }) => {
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Fournisseur :', 'PLOM01');
  await fiche.remplir('No facture :', codeUnique('FA-'));
  await fiche.remplir('Montant ligne 1', '1000');
  await fiche.remplir('Montant total :', '1194,75');
  expect(await fiche.enregistrerAvecAvertissement()).toBe('Le montant total (1\u00a0194,75) ne correspond pas à la somme des lignes et des taxes (1\u00a0149,75). (9024)');
  await fiche.abandonner();
});

test('Un fournisseur créé apparaît dans la grille', async ({ logik }) => {
  const code = codeUnique('F');
  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', `Fournisseur ${code}`);
  await fiche.enregistrer();
  await logik.rechercher('Nom', code);
  await expect(logik.ligne(code)).toBeVisible();
});
