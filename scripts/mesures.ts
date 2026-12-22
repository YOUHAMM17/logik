import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Compte réellement le code et les tests, pour que la page « méthode » n'affiche que des chiffres vérifiables. */
function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && /\.(ts|vue|css)$/.test(e.name)).map((e) => join(e.parentPath, e.name));
}
const lignes = (dossier: string) => fichiers(dossier).reduce((s, f) => s + readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length, 0);
const scenarios = fichiers('tests/e2e').filter((f) => /\.(spec|setup)\.ts$/.test(f)).reduce((s, f) => s + (readFileSync(f, 'utf8').match(/^test\(/gm) ?? []).length, 0);
const sortie = 'test-results/unitaires.json';
execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--reporter=json', `--outputFile=${sortie}`], { stdio: 'ignore' });
const { numTotalTests: unitaires } = JSON.parse(readFileSync(sortie, 'utf8')) as { numTotalTests: number };

const mesures = { moteur: lignes('moteur'), interface: lignes('client/src'), serveur: lignes('serveur'), tests: lignes('tests'), scenarios, unitaires };
writeFileSync('client/src/mesures.json', `${JSON.stringify(mesures, null, 2)}\n`);
console.log(mesures);
