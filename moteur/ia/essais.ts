import type { Controle, FicheEssai, TestGenere } from './contrats.ts';

/** Fiches d'essai fictives, dans l'esprit d'un tour de roue : ce que l'équipe exécute à la main à chaque version. */
export const FICHES: FicheEssai[] = [
  {
    id: 'CAP-01', pgm: '30.10.101', titre: 'Créer un fournisseur', priorite: 'P1', preconditions: 'Profil administrateur, environnement Acceptation.',
    etapes: ['Ouvrir Comptes à payer, Fournisseurs', 'Ajouter un fournisseur avec un code unique et un nom', 'Enregistrer', 'Rechercher le fournisseur par son nom'],
    resultat: 'La fenêtre se ferme sans avertissement et le fournisseur apparaît dans la grille.',
  },
  {
    id: 'CAP-02', pgm: '30.10.101', titre: 'Refuser un numéro de TPS invalide', priorite: 'P2', preconditions: 'Profil administrateur.',
    etapes: ['Ouvrir Comptes à payer, Fournisseurs', 'Ajouter un fournisseur avec code et nom', 'Saisir « 123 » comme numéro de TPS', 'Enregistrer'],
    resultat: "L'avertissement 9030 s'affiche et le fournisseur n'est pas créé.",
  },
  {
    id: 'GL-01', pgm: '10.20.201', titre: 'Refuser une transaction non balancée', priorite: 'P1', preconditions: 'Période courante ouverte.',
    etapes: ['Ouvrir Grand Livre, Transactions au GL', 'Ajouter une transaction avec un débit de 100,00 et un crédit de 90,00', 'Enregistrer'],
    resultat: "L'avertissement 9007 indique un solde de 10,00.",
  },
  {
    id: 'CAR-01', pgm: '20.10.101', titre: 'Détruire un client sans transaction', priorite: 'P2', preconditions: 'Profil administrateur.',
    etapes: ['Ouvrir Comptes à recevoir, Clients', 'Ajouter un client avec un code unique', 'Le rechercher et le sélectionner', 'Cliquer sur Détruire et confirmer'],
    resultat: "Le client disparaît de la grille, même avec le statut « Tous ».",
  },
];

const ENTETE = "import { codeUnique, expect, test } from '../aides/index.ts';\n\n";

/** Tests rédigés à l'avance, réellement exécutés avant publication. Affichés comme tels en mode secours. */
export const TESTS_SECOURS: Record<string, TestGenere> = {
  'CAP-01': {
    code: `${ENTETE}test('CAP-01 Créer un fournisseur', async ({ logik }) => {
  const code = codeUnique('F');
  const nom = \`Fournisseur \${code}\`;

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', nom);
  await fiche.enregistrer();

  await logik.rechercher('Nom', nom);
  await expect(logik.ligne(code)).toBeVisible();
  await expect(logik.compteur).toHaveText('1 élément(s) trouvé(s)');
});
`,
    hypotheses: ['Les autres champs obligatoires gardent leur valeur par défaut.'],
    couverture: [
      { etape: 'Enregistrer', assertion: 'fiche.enregistrer() attend la fermeture de la fenêtre' },
      { etape: 'Rechercher le fournisseur par son nom', assertion: 'La ligne est visible et le compteur affiche 1 élément' },
    ],
  },
  'CAP-02': {
    code: `${ENTETE}test('CAP-02 Refuser un numéro de TPS invalide', async ({ logik }) => {
  const code = codeUnique('F');

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', \`Essai TPS \${code}\`);
  await fiche.remplir('TPS :', '123');
  expect(await fiche.enregistrerAvecAvertissement()).toContain('(9030)');
  await fiche.abandonner();

  await logik.rechercher('Nom', code);
  await expect(logik.ligne(code)).toHaveCount(0);
});
`,
    hypotheses: ["L'absence du fournisseur est vérifiée dans la grille, pas seulement par le message."],
    couverture: [
      { etape: 'Enregistrer', assertion: "L'avertissement contient le code 9030" },
      { etape: "Le fournisseur n'est pas créé", assertion: 'Aucune ligne ne porte le code' },
    ],
  },
  'GL-01': {
    code: `${ENTETE}test('GL-01 Refuser une transaction non balancée', async ({ logik }) => {
  await logik.ouvrirEcran('Grand Livre', 'Transactions au GL');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Description :', codeUnique('Essai'));
  await fiche.remplir('Compte ligne 1', '612000');
  await fiche.remplir('Débit ligne 1', '100,00');
  await fiche.remplir('Compte ligne 2', '111100');
  await fiche.remplir('Crédit ligne 2', '90,00');

  const message = await fiche.enregistrerAvecAvertissement();
  expect(message).toContain('(9007)');
  expect(message).toContain('10,00');
  await fiche.abandonner();
});
`,
    hypotheses: ['La période courante est ouverte dans les données de départ.'],
    couverture: [{ etape: 'Enregistrer', assertion: "L'avertissement contient le code 9007 et le solde 10,00" }],
  },
  'CAR-01': {
    code: `${ENTETE}test('CAR-01 Détruire un client sans transaction', async ({ logik }) => {
  const code = codeUnique('C');

  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('No client :', code);
  await fiche.remplir('Nom :', \`Client \${code}\`);
  await fiche.enregistrer();

  await logik.rechercher('Nom', code);
  await logik.detruire(code);
  await logik.choisirStatut('Tous');
  await expect(logik.ligne(code)).toHaveCount(0);
});
`,
    hypotheses: ['Un client neuf ne possède aucune transaction.'],
    couverture: [{ etape: 'Cliquer sur Détruire et confirmer', assertion: 'La ligne est absente avec le statut « Tous »' }],
  },
};

const IMPORT_PERMIS = /^import\s*\{[^}]*\}\s*from\s*'\.\.\/aides\/index\.ts';?$/;
const INTERDITS: [RegExp, string][] = [
  [/\brequire\s*\(/, 'require()'], [/\bimport\s*\(/, 'import()'], [/\bprocess\b/, 'process'], [/\bglobalThis\b/, 'globalThis'], [/\beval\s*\(/, 'eval()'],
  [/\bFunction\s*\(/, 'Function()'], [/\bfetch\s*\(/, 'fetch()'], [/\bconstructor\b/, 'constructor'], [/\bimport\.meta\b/, 'import.meta'],
];

/**
 * Contrôle statique d'un test généré, avant qu'un humain puisse l'approuver.
 * Ce filtre écarte les erreurs courantes ; il ne remplace pas la relecture, qui reste obligatoire.
 */
export function verifierCode(code: string): Controle[] {
  const sansTextes = code.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");
  const imports = code.split('\n').filter((l) => /^\s*import\b/.test(l) && !/^\s*import\s*\(/.test(l));
  const importsRefuses = imports.filter((l) => !IMPORT_PERMIS.test(l.trim()));
  const interdits = INTERDITS.filter(([motif]) => motif.test(sansTextes)).map(([, nom]) => nom);
  const assertions = (sansTextes.match(/\bexpect\s*\(/g) ?? []).length;
  const pauses = /waitForTimeout|setTimeout/.test(sansTextes);
  const tests = (sansTextes.match(/\btest\s*\(/g) ?? []).length;
  return [
    { nom: 'Imports', ok: imports.length > 0 && importsRefuses.length === 0, detail: importsRefuses.length ? `Refusé : ${importsRefuses.join(' ')}` : 'Seules les aides du projet sont importées' },
    { nom: 'Appels interdits', ok: interdits.length === 0, detail: interdits.length ? `Refusé : ${interdits.join(', ')}` : 'Aucun accès au système ni au réseau' },
    { nom: 'Assertions', ok: assertions > 0, detail: `${assertions} assertion(s) : un test sans assertion est vert pour rien` },
    { nom: 'Attentes fixes', ok: !pauses, detail: pauses ? 'Une pause fixe rend le test lent et instable' : 'Aucune pause fixe' },
    { nom: 'Un seul test', ok: tests === 1, detail: `${tests} test(s) déclaré(s)` },
  ];
}
