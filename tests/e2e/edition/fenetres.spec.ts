import { codeUnique, expect, Logik, test } from '../aides/index.ts';

test.use({ storageState: { cookies: [], origins: [] } });

test('Deux onglets, deux environnements : chacun écrit chez lui', async ({ context }) => {
  const entrer = async (environnement: 'Acceptation' | 'Test') => {
    const page = await context.newPage();
    await page.goto('./#/connexion');
    await page.getByLabel('Environnement :').selectOption({ label: environnement });
    await page.getByRole('button', { name: 'Entrer en démo' }).click();
    await expect(page.locator('.pied b')).toHaveText(environnement);
    return new Logik(page, context);
  };
  const acceptation = await entrer('Acceptation');
  const essai = await entrer('Test');
  const code = codeUnique('F');
  await acceptation.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await acceptation.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', `Fournisseur ${code}`);
  await fiche.enregistrer();
  await acceptation.rechercher('Nom', code);
  await expect(acceptation.ligne(code)).toBeVisible();
  await essai.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  await essai.rechercher('Nom', code);
  await expect(essai.compteur).toHaveText('0 élément(s) trouvé(s)');
});

test("Une fiche ouverte avant un changement de compagnie refuse d'enregistrer", async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  const logik = new Logik(page, context);
  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('No client :', codeUnique('C'));
  await fiche.remplir('Nom :', 'Mauvaise compagnie');
  await page.getByTitle('Changer de compagnie').click();
  await page.getByLabel('Compagnie').selectOption({ label: 'Coopérative de la Rivière-Bleue (DÉMO)' });
  await expect(page.locator('.barre .nom')).toHaveText('Coopérative de la Rivière-Bleue (DÉMO)');
  await fiche.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(fiche.page.getByRole('alertdialog')).toContainText('(9402)');
  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  await logik.rechercher('Nom', 'Mauvaise compagnie');
  await expect(logik.compteur).toHaveText('0 élément(s) trouvé(s)');
});
