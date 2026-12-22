import { expect, test } from './aides/index.ts';

/**
 * Garde-fou : la session n'est enregistrée que si la connexion a réellement abouti.
 * Sinon toute la suite tournerait sans session et ressemblerait à une régression générale.
 */
test('Connexion et ouverture de session', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('bienvenue dans l\'application Logik');
  await expect(page).toHaveTitle(/Accueil - Acceptation - \d+\.\d+\.\d+/);
  await page.context().storageState({ path: process.env.LOGIK_SESSION! });
});
