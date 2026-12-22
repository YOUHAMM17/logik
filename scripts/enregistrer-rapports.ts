import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RapportQA } from '../moteur/ia/contrats.ts';
import { PANNES } from '../moteur/ia/pannes.ts';

/**
 * Exécute réellement la suite, sans panne puis avec chacune, et range les rapports
 * dans l'édition web, qui ne peut pas lancer Playwright elle-même.
 */
const sortie = 'client/public/rapports';
const temporaire = 'test-results/enregistrement';
rmSync(temporaire, { recursive: true, force: true });

function executer(id: string, panne: string, port: number): Promise<RapportQA> {
  return new Promise((resoudre, rejeter) => {
    const dossier = join(temporaire, id);
    const p = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--project', 'parcours', '--project', 'generes', '--reporter', './tests/e2e/rapporteur.ts', '--output', `${temporaire}/sortie-${id}`, '--trace', 'off'], {
      env: { ...process.env, LOGIK_PANNES: panne, LOGIK_PORT_TEST: String(port), LOGIK_RAPPORT: dossier }, stdio: ['ignore', 'ignore', 'inherit'],
    });
    p.once('close', () => {
      try { resoudre(JSON.parse(readFileSync(join(dossier, 'rapport.json'), 'utf8')) as RapportQA); } catch (e) { rejeter(e as Error); }
    });
  });
}

const scenarios = [{ id: 'aucune', panne: '' }, ...PANNES.map((p) => ({ id: p.cle as string, panne: p.cle as string }))];
const rapports: RapportQA[] = [];
for (let i = 0; i < scenarios.length; i += 3) {
  rapports.push(...await Promise.all(scenarios.slice(i, i + 3).map((s, k) => executer(s.id, s.panne, 4200 + i + k))));
}
rmSync(sortie, { recursive: true, force: true });
mkdirSync(sortie, { recursive: true });
for (const r of rapports) if (r.echecs.length) cpSync(join(temporaire, r.id), join(sortie, r.id), { recursive: true, filter: (f) => !f.endsWith('rapport.json') });
writeFileSync(join(sortie, 'index.json'), JSON.stringify(rapports));

for (const r of rapports) {
  console.log(`\n${r.id} : ${r.tests.filter((t) => t.statut === 'réussi').length}/${r.tests.length} réussis. ${r.regles.synthese}`);
  for (const v of r.regles.verdicts) console.log(`  ${v.categorie.padEnd(15)} ${v.test} : ${v.justification.slice(0, 150)}`);
}
