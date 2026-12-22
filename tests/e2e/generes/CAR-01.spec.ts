import { codeUnique, expect, test } from '../aides/index.ts';

test('CAR-01 Détruire un client sans transaction', async ({ logik }) => {
  const code = codeUnique('C');

  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('No client :', code);
  await fiche.remplir('Nom :', `Client ${code}`);
  await fiche.enregistrer();

  await logik.rechercher('Nom', code);
  await logik.detruire(code);
  await logik.choisirStatut('Tous');
  await expect(logik.ligne(code)).toHaveCount(0);
});
