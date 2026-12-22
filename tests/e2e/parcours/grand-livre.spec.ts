import { codeUnique, expect, test } from '../aides/index.ts';

test('Une transaction balancée s\'inscrit au grand livre', async ({ logik }) => {
  const description = codeUnique('Essai GL ');
  await logik.ouvrirEcran('Grand Livre', 'Transactions au GL');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Description :', description);
  await fiche.remplir('Compte ligne 1', '612000');
  await fiche.remplir('Débit ligne 1', '1 234,56');
  await fiche.remplir('Compte ligne 2', '111100');
  await fiche.remplir('Crédit ligne 2', '1 234,56');
  await fiche.enregistrer();

  await logik.rechercher('Description', description);
  await expect(logik.ligne(description)).toContainText('1\u00a0234,56');
});

test('La balance de vérification balance', async ({ logik }) => {
  await logik.ouvrirEcran('Grand Livre', 'Balance de vérification');
  const { page } = await logik.capturerFiche(() => logik.page.getByRole('button', { name: 'Imprimer', exact: true }).click());
  const total = page.getByRole('row', { name: /^TOTAL/ }).getByRole('cell');
  await expect(total.nth(2)).toHaveText('0,00');
  await expect(total.nth(5)).toHaveText('0,00');
  await expect(total.nth(3)).toHaveText(await total.nth(4).innerText());
});
