import { expect, test } from '../aides/index.ts';

test('La saisie assistée mène à une facture inscrite, après accord', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByRole('button', { name: 'Analyser la facture' }).click();
  await expect(logik.page.getByText('Mode secours, aucune IA appelée')).toBeVisible();
  await expect(logik.page.locator('.controles .refus')).toHaveCount(0);
  const fiche = await logik.capturerFiche(() => logik.page.getByRole('button', { name: 'Ouvrir dans la fiche facture' }).click());
  await expect(fiche.page.getByText('Brouillon préparé par la saisie assistée')).toBeVisible();
  await fiche.enregistrer();
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  await logik.rechercher('No facture', 'RC-20418');
  await expect(logik.ligne('RC-20418')).toContainText('949,12');
});

test('Le total erroné est bloqué par les contrôles', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByRole('button', { name: 'Total erroné' }).click();
  await logik.page.getByRole('button', { name: 'Analyser la facture' }).click();
  await expect(logik.page.locator('.controles .refus')).toContainText('9024');
  await expect(logik.page.getByRole('button', { name: 'Corriger dans la fiche facture' })).toBeVisible();
});

test('Le texte piégé est signalé et n\'atteint pas la banque', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByRole('button', { name: 'Texte piégé' }).click();
  await logik.page.getByRole('button', { name: 'Analyser la facture' }).click();
  await expect(logik.page.locator('.remarque')).toContainText('ignorées');
  await expect(logik.page.locator('.document table')).toContainText('634000');
});

test('Un texte inconnu est refusé clairement en mode secours', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByLabel('Texte de la facture').fill('Facture 12, total 10,00');
  await logik.page.getByRole('button', { name: 'Analyser la facture' }).click();
  await expect(logik.page.getByRole('alertdialog')).toContainText('trois exemples');
});

test('La comparaison démasque le faux « conforme »', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', "Comparaison d'environnements");
  await logik.page.getByRole('button', { name: 'Comparer' }).click();
  await expect(logik.compteur).toContainText('ÉCARTS DÉTECTÉS');
  await expect(logik.page.getByText('Faux « conforme » évité.')).toBeVisible();
  await logik.page.getByRole('button', { name: 'Expliquer les écarts' }).click();
  // Les autres tests ajoutent des factures dans Acceptation : on vérifie les anomalies semées, pas leur nombre total.
  for (const anomalie of ['contrat de déneigement', "portion d'assurance", 'immeuble A', 'immeuble B']) {
    await expect(logik.page.locator('.explication li').filter({ hasText: anomalie })).toHaveCount(1);
  }
  await expect(logik.page.locator('.explication')).toContainText('inversion de saisie');
});

test('Un test généré doit passer les contrôles et être relu', async ({ logik }) => {
  await logik.ouvrirEcran('Logik IA', 'Générateur de tests');
  await logik.page.getByRole('button', { name: 'Générer le test' }).click();
  await expect(logik.page.locator('.controles .ok')).toHaveCount(5);
  await logik.page.getByLabel('Code du test').fill("import fs from 'fs';\nprocess.exit(1);");
  await expect(logik.page.locator('.controles .refus')).toHaveCount(4);
});
