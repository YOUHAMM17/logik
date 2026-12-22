import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Publie l'édition web sur la branche gh-pages, servie par GitHub Pages. Lancer « npm run build:web » avant. */
const git = (args: string[], dossier = '.') => execFileSync('git', args, { cwd: dossier, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const origine = git(['remote', 'get-url', 'origin']);
const revision = git(['rev-parse', '--short', 'HEAD']);
const copie = mkdtempSync(join(tmpdir(), 'logik-pages-'));
try {
  git(['clone', '--quiet', '--depth', '1', '--branch', 'gh-pages', origine, copie]);
  git(['rm', '-rq', '--ignore-unmatch', '.'], copie);
  cpSync('dist-web', copie, { recursive: true });
  writeFileSync(join(copie, '.nojekyll'), '');
  git(['add', '-A'], copie);
  if (git(['status', '--porcelain'], copie) === '') console.log('Le site est déjà à jour.');
  else {
    git(['commit', '--quiet', '-m', process.env.LOGIK_MESSAGE ?? `Publication de la version ${revision}`], copie);
    git(['push', '--quiet', 'origin', 'gh-pages'], copie);
    console.log(`Version ${revision} publiée. GitHub met en général une minute à l'afficher.`);
  }
} finally { rmSync(copie, { recursive: true, force: true }); }
