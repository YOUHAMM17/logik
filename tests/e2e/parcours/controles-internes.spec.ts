import { codeUnique, expect, Logik, test, type Fiche } from '../aides/index.ts';

/** Remplit une facture au-dessus du seuil d'approbation, sans l'enregistrer. */
async function remplirGrosseFacture(fiche: Fiche, numero: string): Promise<void> {
  await fiche.remplir('Fournisseur :', 'PLOM01');
  await fiche.remplir('No facture :', numero);
  await fiche.remplir('Montant ligne 1', '6000');
  await fiche.remplir('Montant total :', '6898,50');
}

test('Une facture importante exige une deuxième personne', async ({ logik, context }) => {
  const numero = codeUnique('GF-');
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  const fiche = await logik.nouvelleFiche();
  await remplirGrosseFacture(fiche, numero);
  await fiche.enregistrer();

  await logik.ouvrirEcran('Comptes à payer', 'Approbation des factures');
  await logik.ligne(numero).click();
  await logik.page.getByRole('button', { name: 'Approuver', exact: true }).click();
  await expect(logik.page.getByRole('alertdialog')).toContainText('(9014)');

  const page = await context.newPage();
  await page.goto('./#/connexion');
  await page.getByLabel('Profil :').selectOption('gestion');
  await page.getByRole('button', { name: 'Entrer en démo' }).click();
  const gestion = new Logik(page, context);
  await gestion.ouvrirEcran('Comptes à payer', 'Approbation des factures');
  await gestion.ligne(numero).click();
  await page.getByRole('button', { name: 'Approuver', exact: true }).click();
  await expect(gestion.compteur).toContainText(`${numero} approuvée`);
  await gestion.ouvrirEcran('Comptes à payer', 'Paiements en lot');
  await expect(gestion.ligne(numero)).toBeVisible();
});

test("Une période ne se ferme pas tant qu'une facture attend", async ({ logik }) => {
  await logik.ouvrirEcran('Comptes à payer', 'Factures');
  const fiche = await logik.nouvelleFiche();
  await remplirGrosseFacture(fiche, codeUnique('GF-'));
  await fiche.enregistrer();
  await logik.ouvrirEcran('Grand Livre', 'Fin de période');
  await expect(logik.page.getByRole('listitem').filter({ hasText: 'Factures approuvées' })).toContainText('en attente');
  await logik.page.getByRole('button', { name: 'Fermer la période' }).click();
  await expect(logik.page.getByRole('alertdialog')).toContainText('(9013)');
});

test("La piste d'audit montre l'ancienne et la nouvelle valeur", async ({ logik }) => {
  const code = codeUnique('F');
  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const creation = await logik.nouvelleFiche();
  await creation.remplir('# Fourn. :', code);
  await creation.remplir('Nom :', `Fournisseur ${code}`);
  await creation.remplir('Ville :', 'Longueuil');
  await creation.enregistrer();
  await logik.rechercher('Nom', code);
  const modification = await logik.ouvrirFiche(code);
  await modification.remplir('Ville :', 'Laval');
  await modification.enregistrer();

  await logik.ouvrirEcran('Gestion de système', "Piste d'audit");
  await logik.rechercher('Enregistrements touchés', code);
  const audit = await logik.capturerFiche(() => logik.page.getByRole('row').filter({ hasText: 'modification' }).filter({ hasText: code }).dblclick());
  await expect(audit.page.getByRole('row', { name: 'Ville Longueuil Laval' })).toBeVisible();
});
