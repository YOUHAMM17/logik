import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const RACINE = resolve(import.meta.dirname, '..');

/** Réglages locaux facultatifs : clé d'accès à l'IA, modèle, port. */
const fichierEnv = join(RACINE, '.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

const env = process.env;
/** Dossier où « ant auth login » range l'accès, selon le système. */
const dossierAcces = env.ANTHROPIC_CONFIG_DIR
  ?? (process.platform === 'win32' ? join(env.APPDATA ?? homedir(), 'Anthropic') : join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'anthropic'));
export const config = {
  port: Number(env.PORT ?? 4000),
  donnees: resolve(env.LOGIK_DONNEES ?? join(RACINE, 'donnees')),
  /** Date figée pour les tests, sinon la date du poste. */
  date: env.LOGIK_DATE,
  pannes: env.LOGIK_PANNES,
  modele: env.LOGIK_MODELE || 'claude-opus-5-6',
  navigateur: env.LOGIK_NAVIGATEUR,
  ia: env.LOGIK_IA !== 'non' && Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || existsSync(dossierAcces)),
};
