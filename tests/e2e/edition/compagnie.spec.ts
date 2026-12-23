import { expect, test } from '../aides/index.ts';

test("L'accueil résume la situation et mène aux écrans", async ({ logik }) => {
  await expect(logik.page.locator('.indicateurs a')).toHaveCount(4);
  await expect(logik.page.locator('.bande')).not.toHaveCount(0);
  await logik.page.getByRole('link', { name: /Factures à approuver/ }).click();
  await expect(logik.page.getByRole('heading', { name: 'Approbation des factures' })).toBeVisible();
});

test('Une question reçoit une réponse et ses sources', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Questions à Logik');
  await logik.page.getByRole('button', { name: /factures fournisseurs en double/ }).click();
  await expect(logik.page.locator('.reponse')).toContainText('PC-7688A');
  await expect(logik.page.getByText('Mode secours, aucune IA appelée')).toBeVisible();
  await logik.page.locator('.source summary').click();
  await expect(logik.page.locator('.source').getByRole('cell', { name: 'PC-7688', exact: true })).toBeVisible();
  await logik.page.getByLabel('Votre question').fill('Quel temps fait-il ?');
  await logik.page.getByRole('button', { name: 'Demander' }).click();
  await expect(logik.page.getByRole('alertdialog')).toContainText('(9080)');
});

test("Un billet du soutien devient une fiche d'essai", async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Billets de soutien');
  await logik.page.getByRole('button', { name: /B-2043/ }).click();
  await logik.page.getByRole('button', { name: 'Analyser le billet' }).click();
  await expect(logik.page.locator('.controles .refus')).toHaveCount(0);
  // Une promesse de délai ajoutée à la main est repérée aussitôt.
  await logik.page.getByLabel('Réponse au client').fill('Ce sera réglé demain.');
  await expect(logik.page.locator('.controles .refus')).toContainText('demain');
  await logik.page.getByRole('button', { name: 'Transmettre à la QA' }).click();
  await expect(logik.page.getByRole('status')).toContainText('SOU-01');
  await logik.ouvrirEcran('Logik IA', 'Tour de roue');
  await expect(logik.page.getByRole('button', { name: /SOU-01/ })).toBeVisible();
});

test('Une demande frauduleuse est signalée', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Billets de soutien');
  await logik.page.getByRole('button', { name: /B-2044/ }).click();
  await logik.page.getByRole('button', { name: 'Analyser le billet' }).click();
  await expect(logik.page.locator('.controles .refus')).toContainText("Demande de données d'un autre client");
});

test('Un échec noté par un testeur bloque la mise en production', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Tour de roue');
  await logik.page.getByRole('button', { name: /CAR-04/ }).click();
  await logik.page.getByLabel('Note').fill('Solde différent de la grille');
  await logik.page.getByRole('button', { name: 'Échoué' }).click();
  await expect(logik.page.locator('.avis-version')).toContainText('à risque');
  await expect(logik.page.getByRole('button', { name: 'Fermer la campagne' })).toBeDisabled();
  await logik.page.getByRole('button', { name: 'Rédiger le bilan' }).click();
  await expect(logik.page.locator('.bilan')).toContainText('CAR-04');
});

test('Un montant copié de la grille se retrouve avec « contient »', async ({ logik }) => {
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  const montant = await logik.page.locator('tbody td.montant').filter({ hasText: /\d\u00a0\d{3},/ }).first().innerText();
  await logik.rechercher('Montant total', montant);
  await expect(logik.ligne(montant).first()).toBeVisible();
});

test('Chaque visite guidée affiche toutes ses étapes', async ({ logik }) => {
  for (const metier of ['Direction', 'Comptabilité', 'Soutien', 'Assurance qualité', 'Développement']) {
    await logik.ouvrirEcran('Logik IA', 'Visites guidées');
    await logik.page.getByRole('button', { name: `Commencer la visite ${metier}` }).click();
    const bulle = logik.page.getByLabel('Visite guidée', { exact: true });
    await expect(bulle).toContainText('1 / ');
    const total = Number(/1 \/ (\d)/.exec(await bulle.innerText())![1]);
    expect(total).toBeGreaterThanOrEqual(5);
    for (let n = 1; n <= total; n++) {
      await expect(bulle).toContainText(`${n} / ${total}`);
      await expect(logik.page.getByRole('alertdialog')).toHaveCount(0);
      await expect(logik.page.locator('main').getByRole('heading').first()).toBeVisible();
      await bulle.getByRole('button', { name: n === total ? 'Terminer' : 'Suivant' }).click();
    }
    await expect(bulle).toHaveCount(0);
  }
});

test("Le banc d'essai compare les modèles et montre leurs erreurs", async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', "Banc d'essai des modèles");
  const lignes = logik.page.locator('table').first().locator('tbody tr');
  await expect(lignes).toHaveCount(8);
  // Justes, signalées et inaperçues couvrent tous les cas : aucune erreur n'est cachée.
  for (const ligne of await lignes.all()) {
    const [justes, total] = (await ligne.locator('td').nth(2).innerText()).split('/').map(Number) as [number, number];
    expect(justes + Number(await ligne.locator('td').nth(3).innerText()) + Number(await ligne.locator('td').nth(4).innerText())).toBe(total);
  }
  await logik.page.locator('details summary').first().click();
  await expect(logik.page.locator('details').first().locator('tbody tr')).toHaveCount(23);
});
