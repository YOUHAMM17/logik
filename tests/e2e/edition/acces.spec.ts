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

test('Une visite ne mène jamais un commis vers un écran refusé', async ({ browser, baseURL }) => {
  const contexte = await browser.newContext({ baseURL: baseURL!, storageState: { cookies: [], origins: [] } });
  const page = await contexte.newPage();
  await page.goto('./');
  await page.getByLabel('Profil :').selectOption('commis');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  await expect(page.locator('.tableau-bord')).toBeVisible();
  for (const metier of ['Soutien', 'Comptabilité']) {
    await page.goto('./#/page/visites');
    await page.getByRole('button', { name: `Commencer la visite ${metier}` }).click();
    const bulle = page.getByLabel('Visite guidée', { exact: true });
    await expect(bulle).toBeVisible();
    while (await bulle.getByRole('button', { name: 'Suivant' }).isVisible()) {
      const avant = await bulle.locator('h2').innerText();
      await bulle.getByRole('button', { name: 'Suivant' }).click();
      await expect(bulle.locator('h2')).not.toHaveText(avant);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
    }
    await bulle.getByRole('button', { name: 'Terminer' }).click();
  }
  await page.goto('./#/page/finPeriode');
  await expect(page.getByRole('alertdialog')).toContainText('(9403)');
  await expect(page.getByRole('button', { name: 'Fermer la période' })).toHaveCount(0);
  await contexte.close();
});
