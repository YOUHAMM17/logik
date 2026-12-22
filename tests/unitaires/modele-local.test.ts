import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ANALYSES_SECOURS } from '../../moteur/ia/billets.ts';
import { monter } from './aides.ts';

/** Même chemin que Claude, mais vers un faux Ollama : format imposé, outils, pannes. */
let serveur: Server;
let dossier: string;
let repondre: () => { statut: number; corps: unknown };
let recu: Record<string, unknown> = {};
let ia: typeof import('../../serveur/ia/usages.ts');

const message = (m: object, reste = {}) => ({ statut: 200, corps: { model: 'essai:4b', done_reason: 'stop', prompt_eval_count: 900, eval_count: 100, message: { role: 'assistant', content: '', ...m }, ...reste } });

beforeAll(async () => {
  serveur = createServer((requete, reponse) => {
    let corps = '';
    requete.on('data', (m) => { corps += m; });
    requete.on('end', () => { recu = JSON.parse(corps) as typeof recu; const r = repondre(); reponse.writeHead(r.statut, { 'content-type': 'application/json' }).end(JSON.stringify(r.corps)); });
  });
  await new Promise<void>((ok) => { serveur.listen(0, '127.0.0.1', ok); });
  dossier = mkdtempSync(join(tmpdir(), 'logik-local-'));
  Object.assign(process.env, { LOGIK_FOURNISSEUR: 'local', LOGIK_MODELE: 'essai:4b', LOGIK_OLLAMA_URL: `http://127.0.0.1:${(serveur.address() as { port: number }).port}/`, LOGIK_DONNEES: dossier, LOGIK_IA: 'oui' });
  ia = await import('../../serveur/ia/usages.ts');
});
afterAll(() => { serveur.close(); rmSync(dossier, { recursive: true, force: true }); });

it('impose le schéma, évite la troncature et indique un modèle local sans coût', async () => {
  repondre = () => message({ content: JSON.stringify(ANALYSES_SECOURS.menu) });
  const r = await ia.analyserBillet('Un écran a disparu.');
  expect(r).toMatchObject({ mode: 'direct', donnees: { pgm: '30.20.203' }, appel: { modele: 'essai:4b', local: true, jetonsEntree: 900 } });
  expect(recu).toMatchObject({ model: 'essai:4b', stream: false, format: { type: 'object' }, options: { num_ctx: 16_384 } });
});

it.each([
  ['un format non respecté', () => message({ content: '{"categorie":"Autre"}' }), 'format demandé'],
  ['une réponse coupée', () => message({ content: '{' }, { done_reason: 'length' }), "n'a pas terminé"],
  ['un modèle absent', () => ({ statut: 404, corps: { error: 'not found' } }), 'ollama pull essai:4b'],
])('explique %s et passe en secours', async (_nom, r, raison) => {
  repondre = r;
  const { BILLETS } = await import('../../moteur/ia/billets.ts');
  expect(await ia.analyserBillet(BILLETS[0]!.texte)).toMatchObject({ mode: 'secours', raison: expect.stringContaining(raison) });
});

it('consulte les données par les mêmes outils, avec les mêmes droits', async () => {
  const m = monter({ utilisateur: 'commis' });
  let tour = 0;
  repondre = () => (++tour === 1
    ? message({ tool_calls: [{ function: { name: 'lire_grille', arguments: { grille: 'employes' } } }, { function: { name: 'lire_grille', arguments: { grille: 'fournisseurs' } } }] })
    : message({ content: 'Voilà.' }));
  const r = await ia.repondreQuestion(async (action, p) => m.appeler(action, p), 'Qui travaille ici ?', '2026-12-15');
  expect(r).toMatchObject({ mode: 'direct', donnees: { reponse: 'Voilà.', sources: [{ titre: 'Fournisseurs' }] }, appel: { jetonsEntree: 1_800 } });
  const outils = (recu.messages as { role: string; content: string }[]).filter((x) => x.role === 'tool');
  expect(outils[0]!.content).toMatch(/^Erreur : /);
  expect(outils[0]!.content).not.toContain('Ladémo');
  expect(outils[1]!.content).toContain('PLOM01');
});

it("la consigne de saisie n'offre que des comptes acceptés par le contrôle", async () => {
  repondre = () => message({ content: '{' });
  await ia.lireFacture(monter().donnees(), 'Facture', '2026-12-15');
  const plan = (recu.messages as { content: string }[])[0]!.content;
  expect(plan).toContain('632000');
  for (const interdit of ['111100', '113200', '113250', '113260']) expect(plan).not.toContain(interdit);
});

it('explique au modèle local le sens des champs, que le format imposé ne transmet pas', async () => {
  repondre = () => message({ content: JSON.stringify(ANALYSES_SECOURS.menu) });
  await ia.analyserBillet('Un écran a disparu.');
  const consigne = (recu.messages as { content: string }[])[0]!.content;
  expect(consigne).toContain("- pgm : Code de l'écran concerné");
  expect(consigne).toContain('- categorie : Un choix parmi : Question, Anomalie');
  expect(consigne).toContain('- fiche.resultat : Résultat attendu');
  await ia.lireFacture(monter().donnees(), 'Facture', '2026-12-15');
  expect((recu.messages as { content: string }[])[0]!.content).toContain('- lignes[].montant : Montant avant taxes');
});

it("un écran inventé est refusé par le schéma, avant même les contrôles", async () => {
  repondre = () => message({ content: JSON.stringify({ ...ANALYSES_SECOURS.menu, pgm: '9013' }) });
  expect(await ia.analyserBillet((await import('../../moteur/ia/billets.ts')).BILLETS[1]!.texte)).toMatchObject({ mode: 'secours' });
});

it("dit qu'Ollama est arrêté quand la connexion est refusée", async () => {
  const { config } = await import('../../serveur/config.ts');
  const adresse = config.ollama;
  try {
    // Le port 9 refuse la connexion : rien n'y écoute.
    Object.assign(config, { ollama: 'http://127.0.0.1:9' });
    const { BILLETS } = await import('../../moteur/ia/billets.ts');
    expect(await ia.analyserBillet(BILLETS[1]!.texte)).toMatchObject({ mode: 'secours', raison: expect.stringContaining('Ollama ne répond pas') });
  } finally { Object.assign(config, { ollama: adresse }); }
});
