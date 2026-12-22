import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { Comparaison } from '../../moteur/comparaison.ts';
import { monter } from './aides.ts';

/**
 * Vérifie le chemin complet des appels à l'IA contre un faux serveur :
 * forme de la requête, journal, rejeu enregistré et refus. Aucun vrai modèle n'est appelé.
 */
let serveur: Server;
let dossier: string;
let repondre: () => { statut: number; corps: unknown };
let recu: Record<string, unknown> = {};
let ia: typeof import('../../serveur/ia/usages.ts');
let journal: typeof import('../../serveur/ia/client.ts').lireJournal;
let comparaison: Comparaison;

const message = (contenu: unknown, stop_reason = 'end_turn') => ({
  statut: 200,
  corps: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason, stop_sequence: null, content: [{ type: 'text', text: JSON.stringify(contenu) }], usage: { input_tokens: 1_000, output_tokens: 200 } },
});
const explication = (transaction: number) => ({ resume: 'Un écart.', causes: [{ transaction, compte: '633000', explication: 'Inversion.', verification: 'Pièce.' }], prochaineEtape: 'Corriger.' });

beforeAll(async () => {
  serveur = createServer((requete, reponse) => {
    let corps = '';
    requete.on('data', (m) => { corps += m; });
    requete.on('end', () => {
      recu = { ...JSON.parse(corps) as object, entetes: requete.headers };
      const r = repondre();
      reponse.writeHead(r.statut, { 'content-type': 'application/json' }).end(JSON.stringify(r.corps));
    });
  });
  await new Promise<void>((ok) => { serveur.listen(0, '127.0.0.1', ok); });
  dossier = mkdtempSync(join(tmpdir(), 'logik-ia-'));
  Object.assign(process.env, { ANTHROPIC_BASE_URL: `http://127.0.0.1:${(serveur.address() as { port: number }).port}`, ANTHROPIC_API_KEY: 'cle-de-test', LOGIK_DONNEES: dossier, LOGIK_IA: 'oui' });
  delete process.env.ANTHROPIC_AUTH_TOKEN;
  ia = await import('../../serveur/ia/usages.ts');
  journal = (await import('../../serveur/ia/client.ts')).lireJournal;
});
beforeEach(() => { comparaison = monter().appeler('comparaison.executer', { rapport: 'balance', criteres: { dePeriode: '2026-10', aPeriode: '2026-12' } }); });
afterAll(() => { serveur.close(); rmSync(dossier, { recursive: true, force: true }); });

it('envoie une requête conforme et journalise le coût', async () => {
  repondre = () => message(explication(comparaison.transactions[0]!.no));
  const r = await ia.expliquerEcarts(comparaison);
  expect(r).toMatchObject({ mode: 'direct', appel: { modele: 'claude-opus-5-6', jetonsEntree: 1_000 }, donnees: { resume: 'Un écart.' } });
  expect(recu).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema' } } });
  expect(recu).not.toHaveProperty('temperature');
  expect(JSON.stringify(recu.entetes)).toContain('server-side-fallback-2026-07-01');
  expect(journal()[0]).toMatchObject({ usage: 'ecarts', mode: 'direct', coutEstime: 0.008 });
});

it('rejoue la vraie réponse enregistrée quand le réseau tombe', async () => {
  repondre = () => ({ statut: 401, corps: { type: 'error', error: { type: 'authentication_error', message: 'x' } } });
  const r = await ia.expliquerEcarts(comparaison);
  expect(r).toMatchObject({ mode: 'enregistre', donnees: { resume: 'Un écart.' }, raison: expect.stringContaining('clé invalide') });
});

it("écarte une réponse qui cite une transaction inexistante, et le dit", async () => {
  repondre = () => message(explication(999_999));
  const r = await ia.expliquerEcarts({ ...comparaison, colonnes: [] });
  expect(r).toMatchObject({ mode: 'secours', raison: expect.stringContaining('999999') });
});

it.each([['refusal'], ['schema_enforcement_failed'], ['max_tokens']])('passe en secours si la réponse s\'arrête sur %s', async (arret) => {
  repondre = () => message(explication(comparaison.transactions[0]!.no), arret);
  const r = await ia.expliquerEcarts({ ...comparaison, colonnes: comparaison.colonnes.slice(0, 2) });
  expect(r!.mode).toBe('secours');
});

it("ne transmet jamais au tri le nom de la panne simulée", async () => {
  repondre = () => message({ synthese: 's', verdicts: [] });
  await ia.trierEchecs({ id: 'x', date: '', dureeMs: 0, panneSimulee: 'PANNE_SECRETE', tests: [], echecs: [{ test: 't', fichier: 'f', message: 'm', preuves: null }], regles: { synthese: '', verdicts: [] } });
  expect(JSON.stringify(recu)).not.toContain('PANNE_SECRETE');
});
