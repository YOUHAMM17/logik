import { expect, test } from '../aides/index.ts';

test("Une paie se calcule et s'inscrit", async ({ logik }) => {
  await logik.ouvrirEcran('Paie', 'Traitement de la paie');
  // Le 14 n'est jamais une date de paie des données de départ : aucune confirmation de doublon.
  const date = logik.page.getByLabel('Date de paie');
  await date.fill(`${(await date.inputValue()).slice(0, 8)}14`);
  await logik.page.getByLabel('Heures supplémentaires Marc Fictif').fill('10');
  await logik.page.getByRole('button', { name: 'Calculer' }).click();
  // 80 h à 25,40 $ et 10 h à une fois et demie.
  await expect(logik.ligne('Marc Fictif')).toContainText('2\u00a0413,00');
  await logik.page.getByRole('button', { name: 'Inscrire la paie' }).click();
  await logik.page.getByRole('alertdialog').getByRole('button').click();
  await expect(logik.page.getByRole('heading', { name: 'Paies', level: 1 })).toBeVisible();
  await expect(logik.page.getByRole('row').nth(1)).toContainText('11\u00a0712,00');
});
