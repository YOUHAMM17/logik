import { expect, test } from '../aides/index.ts';

test('Le commis ne voit pas les écrans refusés, même par leur adresse', async ({ browser, baseURL }) => {
  const contexte = await browser.newContext({ baseURL: baseURL!, storageState: { cookies: [], origins: [] } });
  const page = await contexte.newPage();
  await page.goto('./');
  await page.getByLabel('Profil :').selectOption('commis');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Gestion de système' }).click();
  await expect(page.getByRole('button', { name: 'Utilisateurs', exact: true })).toHaveCount(0);
  await page.goto('./#/grille/utilisateurs');
  await expect(page.getByRole('alertdialog')).toContainText('(9403)');
  await contexte.close();
});

test('Changer de compagnie change les données', async ({ browser, baseURL }) => {
  const contexte = await browser.newContext({ baseURL: baseURL!, storageState: { cookies: [], origins: [] } });
  const page = await contexte.newPage();
  await page.goto('./');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  await page.getByTitle('Changer de compagnie').click();
  await page.getByLabel('Compagnie').selectOption({ label: 'Coopérative de la Rivière-Bleue (DÉMO)' });
  await expect(page.locator('.barre .nom')).toHaveText('Coopérative de la Rivière-Bleue (DÉMO)');
  await contexte.close();
});
