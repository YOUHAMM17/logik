import { codeUnique, expect, test } from '../aides/index.ts';

test('CAP-01 Créer un fournisseur', async ({ logik }) => {
  const code = codeUnique('F');
  const nom = `Fournisseur ${code}`;

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', nom);
  await fiche.enregistrer();

  await logik.rechercher('Nom', nom);
  await expect(logik.ligne(code)).toBeVisible();
  await expect(logik.compteur).toHaveText('1 élément(s) trouvé(s)');
});
