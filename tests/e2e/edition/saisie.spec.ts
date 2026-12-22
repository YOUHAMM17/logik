import { codeUnique, expect, test } from '../aides/index.ts';

test("Un montant illisible bloque l'enregistrement au lieu de garder l'ancien", async ({ logik }) => {
  await logik.ouvrirEcran('Grand Livre', 'Budgets du GL');
  const fiche = await logik.ouvrirFiche('513000');
  await fiche.remplir('Budget annuel ($) :', '12,3,4');
  expect(await fiche.enregistrerAvecAvertissement()).toContain('(9034)');
});

test('Un double clic sur Enregistrer n\'inscrit qu\'une transaction', async ({ logik }) => {
  const description = codeUnique('Double ');
  await logik.ouvrirEcran('Grand Livre', 'Transactions au GL');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Description :', description);
  await fiche.remplir('Compte ligne 1', '612000');
  await fiche.remplir('Débit ligne 1', '10');
  await fiche.remplir('Compte ligne 2', '111100');
  await fiche.remplir('Crédit ligne 2', '10');
  const fermeture = fiche.page.waitForEvent('close');
  await fiche.page.getByRole('button', { name: 'Enregistrer', exact: true }).dblclick({ noWaitAfter: true }).catch(() => undefined);
  await fermeture;
  await logik.rechercher('Description', description);
  await expect(logik.compteur).toHaveText('1 élément(s) trouvé(s)');
});

test("Un brouillon signalé par les contrôles demande une confirmation", async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByRole('button', { name: 'Total erroné' }).click();
  await logik.page.getByRole('button', { name: 'Analyser la facture' }).click();
  const fiche = await logik.capturerFiche(() => logik.page.getByRole('button', { name: 'Corriger dans la fiche facture' }).click());
  await expect(fiche.page.locator('.alertes-ia')).toContainText('9024');
  await fiche.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(fiche.page.getByRole('alertdialog')).toContainText('Avez-vous vérifié ces points ?');
  await fiche.page.getByRole('button', { name: 'Revenir' }).click();
  await expect(fiche.page.locator('.alertes-ia')).toBeVisible();
});
