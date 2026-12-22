import type { Contexte, Etat, Panne } from '../../moteur/types.ts';
import { Hote } from '../../moteur/hote.ts';
import type { NomAction, Parametres, Reponse } from '../../moteur/index.ts';

export const JOUR = '2026-12-15';

/** Moteur en mémoire avec horloge contrôlable. */
export function monter(options: { pannes?: Panne[]; environnement?: 'acceptation' | 'test'; utilisateur?: string; jour?: string } = {}) {
  let etat: Etat | null = null;
  let maintenant = 1_000_000;
  let jetons = 0;
  const pannes = new Set(options.pannes ?? []);
  const hote = new Hote(
    { lire: () => etat, ecrire: (e) => { etat = e; } },
    (): Contexte => ({ aujourdhui: options.jour ?? JOUR, maintenant, pannes, nouveauJeton: () => `j${++jetons}` }),
  );
  const { jeton } = hote.ouvrir({ utilisateur: options.utilisateur ?? 'demo', environnement: options.environnement ?? 'acceptation', compagnie: 'erables' });
  return {
    appeler: <K extends NomAction>(action: K, p: Parametres<K>) => hote.executer(action, p, jeton) as Reponse<K>,
    avancer: (ms: number) => { maintenant += ms; },
    etat: () => etat!,
    donnees: () => etat!.environnements[options.environnement ?? 'acceptation'].erables!,
  };
}

/** Code numérique de l'erreur levée, ou null si l'appel réussit. */
export function codeErreur(f: () => unknown): number | null {
  try { f(); return null; } catch (e) { return (e as { code: number }).code; }
}
