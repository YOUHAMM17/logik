import { spawn } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import type { Panne } from '../moteur/types.ts';
import type { RapportQA } from '../moteur/ia/contrats.ts';
import { ErreurMetier } from '../moteur/erreurs.ts';
import { config, RACINE } from './config.ts';
import { lireJson } from './fichiers.ts';

export const DOSSIER_QA = join(config.donnees, 'qa');
const CONSERVES = 12;

export interface Execution { id: string | null; enCours: boolean; panne: string | null; termines: number; total: number; dernier: string | null; erreur?: string }
let execution: Execution = { id: null, enCours: false, panne: null, termines: 0, total: 0, dernier: null };
export const etatQA = () => execution;

export function lireRapports(): RapportQA[] {
  if (!existsSync(DOSSIER_QA)) return [];
  return readdirSync(DOSSIER_QA).map((id) => lireJson<RapportQA>(join(DOSSIER_QA, id, 'rapport.json'))).filter((r) => r !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Demande au système un port libre, pour ne jamais entrer en conflit avec l'application en cours. */
function portLibre(): Promise<number> {
  return new Promise((resoudre, rejeter) => {
    const s = createServer();
    s.once('error', rejeter);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => resoudre(port)); });
  });
}

/**
 * Lance Playwright dans un processus séparé. La suite démarre sa propre copie de Logik,
 * avec sa base et sa panne : la démonstration en cours n'est jamais touchée.
 * « fiche » exécute seulement ce test généré ; sinon, les parcours et tous les tests approuvés.
 */
export async function lancerSuite(panne: Panne | null, fiche: string | null): Promise<Execution> {
  if (execution.enCours) throw new ErreurMetier(9084, 'Une exécution est déjà en cours. Attendez sa fin.');
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  execution = { id, enCours: true, panne, termines: 0, total: 0, dernier: execution.dernier };
  const port = await portLibre();
  const processus = spawn(process.execPath, [join(RACINE, 'node_modules/@playwright/test/cli.js'), 'test', '--config', 'playwright.config.ts', ...(fiche ? ['--project', 'generes'] : ['--project', 'parcours', '--project', 'generes']), '--reporter', './tests/e2e/rapporteur.ts', '--trace', 'off', ...(fiche ? [`tests/e2e/generes/${fiche}.spec.ts`] : [])], {
    cwd: RACINE,
    env: { ...process.env, LOGIK_PORT_TEST: String(port), LOGIK_PANNES: panne ?? '', LOGIK_RAPPORT: join(DOSSIER_QA, id), NODE_OPTIONS: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let sortie = '';
  const suivre = (morceau: Buffer) => {
    sortie = (sortie + morceau.toString()).slice(-4_000);
    for (const [, termines, total] of morceau.toString().matchAll(/@@(\d+)\/(\d+)/g)) Object.assign(execution, { termines: Number(termines), total: Number(total) });
  };
  processus.stdout.on('data', suivre);
  processus.stderr.on('data', suivre);
  processus.once('close', () => {
    const produit = existsSync(join(DOSSIER_QA, id, 'rapport.json'));
    execution = { ...execution, enCours: false, dernier: produit ? id : execution.dernier, ...(produit ? {} : { erreur: `Playwright n'a pas démarré. ${sortie.trim().slice(-600)}` }) };
    for (const ancien of lireRapports().slice(CONSERVES)) rmSync(join(DOSSIER_QA, ancien.id), { recursive: true, force: true });
  });
  return execution;
}
