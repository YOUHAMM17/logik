import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function lireJson<T>(chemin: string): T | null {
  if (!existsSync(chemin)) return null;
  try { return JSON.parse(readFileSync(chemin, 'utf8')) as T; } catch { return null; }
}

/** Écriture atomique : une coupure en plein enregistrement ne corrompt pas le fichier précédent. */
export function ecrireJson(chemin: string, valeur: unknown): void {
  mkdirSync(dirname(chemin), { recursive: true });
  const temporaire = `${chemin}.tmp`;
  writeFileSync(temporaire, JSON.stringify(valeur));
  renameSync(temporaire, chemin);
}
