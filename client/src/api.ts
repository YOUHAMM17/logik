import type { NomAction, Parametres, Reponse } from '../../moteur/index.ts';
import type { Environnement, Etat, Session } from '../../moteur/types.ts';
import { ErreurMetier } from '../../moteur/erreurs.ts';
import { Hote } from '../../moteur/hote.ts';
import { dateLocale } from '../../moteur/dates.ts';

export const EDITION: 'web' | 'locale' = import.meta.env.MODE === 'web' ? 'web' : 'locale';

const CLE_JETON = 'logik.jeton';
const CLE_ETAT = 'logik.etat';

export const jeton = {
  lire: () => localStorage.getItem(CLE_JETON),
  ecrire: (j: string | null) => (j ? localStorage.setItem(CLE_JETON, j) : localStorage.removeItem(CLE_JETON)),
};

/** Édition web : le moteur tourne dans la page, l'état vit dans le stockage local du visiteur. */
const hote = EDITION === 'web'
  ? new Hote(
      {
        lire: () => {
          try { return JSON.parse(localStorage.getItem(CLE_ETAT) ?? 'null') as Etat | null; } catch { return null; }
        },
        ecrire: (etat) => localStorage.setItem(CLE_ETAT, JSON.stringify(etat)),
      },
      () => ({ aujourdhui: dateLocale(), maintenant: Date.now(), pannes: new Set(), nouveauJeton: () => crypto.randomUUID() }),
    )
  : null;

const auditeurs = new Set<() => void>();
export function surSessionExpiree(f: () => void): void { auditeurs.add(f); }

export async function requete<T>(chemin: string, corps?: unknown): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(`./api/${chemin}`, {
      method: corps === undefined ? 'GET' : 'POST',
      headers: { ...(corps === undefined ? {} : { 'content-type': 'application/json' }), 'x-jeton': jeton.lire() ?? '' },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
    });
  } catch {
    throw new ErreurMetier(9000, 'Le serveur Logik ne répond pas. Vérifiez que « npm start » est toujours actif.', 503);
  }
  const contenu = await reponse.json().catch(() => null) as { code?: number; message?: string } | null;
  if (!reponse.ok) throw new ErreurMetier(contenu?.code ?? 9000, contenu?.message ?? `Erreur ${reponse.status}`, reponse.status);
  return contenu as T;
}

export async function appeler<K extends NomAction>(action: K, parametres: Parametres<K>): Promise<Reponse<K>> {
  try {
    if (hote) return hote.executer(action, parametres, jeton.lire()) as Reponse<K>;
    return await requete<Reponse<K>>(`moteur/${action}`, parametres);
  } catch (e) {
    if (e instanceof ErreurMetier && e.statut === 401) auditeurs.forEach((f) => f());
    throw e;
  }
}

export async function ouvrirSession(p: { utilisateur: string; environnement: Environnement; compagnie: string }): Promise<void> {
  const session = hote ? hote.ouvrir(p) : await requete<Session>('session', p);
  jeton.ecrire(session.jeton);
}
