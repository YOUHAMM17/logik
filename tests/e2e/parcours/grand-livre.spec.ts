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

test('Un relevé bancaire se concilie au cent près', async ({ logik }) => {
  const { page } = logik;
  await logik.ouvrirEcran('Grand Livre', 'Conciliation bancaire');
  const ecart = page.locator('.equation .ecart dd');
  await page.getByRole('button', { name: "Charger le relevé d'exemple" }).click();
  await page.getByRole('button', { name: 'Importer le relevé' }).click();
  await expect(page.getByRole('status')).toContainText('10 lignes appariées');
  await expect(ecart).not.toHaveText('0,00');
  await expect(page.getByRole('button', { name: 'Conclure la conciliation' })).toBeDisabled();

  await page.getByRole('button', { name: /propositions à l'IA/ }).click();
  await expect(page.getByText('Mode secours, aucune IA appelée')).toBeVisible();
  const ligne = (texte: string) => page.getByRole('article').filter({ hasText: texte });
  for (const texte of ['DEPOT AU COMPTOIR', 'INTERETS CREDITEURS', 'FRAIS FORFAIT']) {
    await ligne(texte).getByRole('button', { name: 'Reprendre cette proposition' }).click();
    await ligne(texte).getByRole('button', { name: /apparier/i }).click();
    await expect(ligne(texte)).toHaveCount(0);
  }
  // Aucune règle ne connaît cet achat : c'est à la personne de choisir le compte.
  await ligne('ACHAT DEBIT PAPETERIE').getByRole('button', { name: 'Régler à la main' }).click();
  await ligne('ACHAT DEBIT PAPETERIE').getByRole('combobox').selectOption('612000');
  await ligne('ACHAT DEBIT PAPETERIE').getByRole('button', { name: /Inscrire l'écriture/ }).click();
  await expect(ecart).toHaveText('0,00');
  await page.getByRole('button', { name: 'Conclure la conciliation' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('au cent près');
});
