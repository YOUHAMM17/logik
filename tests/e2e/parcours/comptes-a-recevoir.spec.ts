import { codeUnique, expect, test } from '../aides/index.ts';

test('Un client se crée, puis se détruit', async ({ logik }) => {
  const code = codeUnique('C');
  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('No client :', code);
  await fiche.remplir('Nom :', `Client ${code}`);
  await fiche.enregistrer();
  await logik.rechercher('Nom', code);
  await logik.detruire(code);
  await expect(logik.compteur).toHaveText('0 élément(s) trouvé(s)');
});

test('Un encaissement solde la facture du client', async ({ logik }) => {
  const remarque = codeUnique('Client ');
  const code = codeUnique('E');
  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const client = await logik.nouvelleFiche();
  await client.remplir('No client :', code);
  await client.remplir('Nom :', remarque);
  await client.remplir('Compte vente :', '512000');
  await client.enregistrer();

  await logik.ouvrirEcran('Comptes à recevoir', 'Facturation');
  const facture = await logik.nouvelleFiche();
  await facture.remplir('No client :', code);
  await facture.remplir('Prix ligne 1', '250');
  await facture.enregistrer();

  await logik.ouvrirEcran('Comptes à recevoir', 'Encaissements');
  const encaissement = await logik.nouvelleFiche();
  await encaissement.remplir('No client :', code);
  await encaissement.remplir('Montant reçu :', '250');
  await encaissement.page.getByRole('button', { name: 'Distribuer' }).click();
  await encaissement.enregistrer();
  await logik.rechercher('Client', remarque);
  await expect(logik.ligne(remarque)).toContainText('Oui');

  await logik.ouvrirEcran('Comptes à recevoir', 'Facturation');
  await logik.rechercher('Nom', remarque);
  await expect(logik.ligne(remarque)).toContainText('Encaissée');
});
