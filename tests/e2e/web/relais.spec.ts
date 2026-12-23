import { expect, test } from '../aides/index.ts';
import type { Page } from '@playwright/test';

const RELAIS = 'https://relais.exemple';
const appel = { modele: 'modele-essai', date: '2026-12-15T12:00:00Z', dureeMs: 2_400, jetonsEntree: 900, jetonsSortie: 100 };

/** Branche le site à un relais simulé, puis le recharge : l'adresse se lit au démarrage. */
async function brancher(page: Page, repondre: (usage: string, corps: { echanges?: unknown[] }) => { statut?: number; corps: unknown }): Promise<void> {
  await page.route('**/relais.json', (r) => r.fulfill({ json: { url: RELAIS } }));
  await page.route(`${RELAIS}/**`, async (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const { statut = 200, corps } = repondre(new URL(r.request().url()).pathname.split('/').pop()!, r.request().postDataJSON() as { echanges?: unknown[] });
    return r.fulfill({ status: statut, headers: cors, json: corps });
  });
  await page.reload();
}

test('Une question libre reçoit une réponse en direct, appuyée sur les données de la page', async ({ logik }) => {
  await brancher(logik.page, (_u, { echanges = [] }) => ({
    corps: echanges.length === 0
      ? { texte: '', appels: [{ id: 'a1', nom: 'lire_grille', parametres: { grille: 'fournisseurs' } }], appel }
      : { texte: 'Le fournisseur PLOM01 est Plomberie Rive-Claire.', appels: [], appel },
  }));
  await logik.ouvrirEcran('Logik IA', 'Questions à Logik');
  await expect(logik.page.getByText("N'y mettez aucune vraie donnée")).toBeVisible();
  await logik.page.getByLabel('Votre question').fill('Qui est PLOM01 ?');
  await logik.page.getByRole('button', { name: 'Demander' }).click();
  await expect(logik.page.locator('.reponse')).toContainText('Rive-Claire');
  await expect(logik.page.getByText("Réponse de l'IA, en direct")).toBeVisible();
  await expect(logik.page.locator('.source')).toHaveCount(1);
  await logik.ouvrirEcran('Logik IA', 'Journal des appels IA');
  await expect(logik.page.getByRole('cell', { name: 'modele-essai' })).toBeVisible();
});

test("Quand l'allocation du jour est épuisée, le mode secours prend la relève et le dit", async ({ logik }) => {
  const message = "L'allocation gratuite du jour est épuisée.";
  await brancher(logik.page, () => ({ statut: 429, corps: { message } }));
  await logik.ouvrirEcran('Logik IA', 'Billets de soutien');
  await logik.page.getByRole('button', { name: 'Analyser le billet' }).click();
  await expect(logik.page.getByText('Mode secours, aucune IA appelée')).toBeVisible();
  await expect(logik.page.getByText(message)).toBeVisible();
  // Un billet inconnu n'a pas de réponse préparée : on l'explique au lieu d'en inventer une.
  await logik.page.getByLabel('Texte du billet').fill('Mon imprimante est en feu.');
  await logik.page.getByRole('button', { name: 'Analyser le billet' }).click();
  await expect(logik.page.getByRole('alertdialog')).toContainText(message);
});

test('Une fiche sans test préparé peut être rédigée en direct', async ({ logik }) => {
  let recu = '';
  await brancher(logik.page, (_u, corps) => {
    recu = JSON.stringify(corps);
    return { corps: { donnees: { code: "import { expect, test } from '../aides/index.ts';\n\ntest('x', async ({ logik }) => { await expect(logik.compteur).toBeVisible(); });\n", hypotheses: [], couverture: [] }, appel } };
  });
  await logik.ouvrirEcran('Logik IA', 'Générateur de tests');
  await logik.page.getByLabel("Fiche d'essai").selectOption('CAP-03');
  await logik.page.getByRole('button', { name: 'Générer le test' }).click();
  await expect(logik.page.getByLabel('Code du test')).toHaveValue(/logik\.compteur/);
  await expect(logik.page.getByText("Ce test n'a pas été exécuté")).toBeVisible();
  // Le modèle reçoit les vraies aides du projet, pas un résumé.
  expect(recu).toContain('enregistrerAvecAvertissement');
});

test('Le testeur IA trouve un défaut caché, preuves à l\'appui', async ({ logik }) => {
  const gestes = [
    { id: 'a1', nom: 'saisir_facture_fournisseur', parametres: { fournisseur: 'BURE01', noFacture: 'ESS-1', montantAvantTaxes: 1_000, totalSaisi: 1_149.75 } },
    { id: 'a2', nom: 'conclure', parametres: { verdict: 'échoué', attendu: 'TVQ de 99,75', obtenu: 'Logik calcule 1 145,00.' } },
  ];
  const envois: string[] = [];
  await brancher(logik.page, (_u, corps) => { envois.push(JSON.stringify(corps)); return { corps: { texte: '', appels: [gestes[(corps.echanges ?? []).length / 2]], appel } }; });
  await logik.ouvrirEcran('Logik IA', 'Testeur IA');
  await logik.page.getByLabel('Défaut caché').selectOption('taxe');
  await logik.page.getByRole('button', { name: "Lancer l'essai" }).click();
  await expect(logik.page.getByRole('status')).toContainText("L'IA a trouvé le défaut");
  await expect(logik.page.locator('.gestes li')).toContainText('(9024)');
  // Le modèle ne reçoit que la fiche : ni le nom du défaut, ni un indice.
  expect(envois.join()).not.toMatch(/taxe"|9,5 %/);
  // Un essai sur une copie faussée ne se note pas dans la campagne.
  await expect(logik.page.getByRole('button', { name: /noter ce constat/ })).toHaveCount(0);
});

test('Une photo devient un texte à relire, puis suit le chemin habituel', async ({ logik }) => {
  let image = '';
  await brancher(logik.page, (usage, corps) => {
    if (usage !== 'transcription') return { statut: 429, corps: { message: 'Arrêt.' } };
    image = (corps as { image: string }).image;
    return { corps: { donnees: { texte: 'PLOMBERIE RIVE-CLAIRE INC.\nTOTAL À PAYER 438,51 $' }, appel } };
  });
  await logik.ouvrirEcran('Logik IA', 'Saisie assistée de facture');
  await logik.page.getByRole('button', { name: "Essayer avec une photo d'exemple" }).click();
  await expect(logik.page.getByLabel('Texte de la facture')).toHaveValue(/438,51/);
  await expect(logik.page.getByAltText('Facture photographiée')).toBeVisible();
  expect(image).toMatch(/^data:image\/jpeg;base64,/);
  expect(image.length).toBeLessThan(700_000);
});
