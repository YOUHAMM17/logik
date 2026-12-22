import type { NomAction, Parametres, Reponse } from '../../moteur/index.ts';
import type { Environnement, Etat, Session } from '../../moteur/types.ts';
import { ErreurMetier } from '../../moteur/erreurs.ts';
import { Hote } from '../../moteur/hote.ts';
import { dateLocale } from '../../moteur/dates.ts';

export const EDITION: 'web' | 'locale' = import.meta.env.MODE === 'web' ? 'web' : 'locale';

const CLE_JETON = 'logik.jeton';
const CLE_ETAT = 'logik.etat';

/**
 * Chaque onglet garde sa propre session : on peut comparer Acceptation et Test côte à côte.
 * Un nouvel onglet reprend la dernière session ouverte ; une fiche hérite de celle de sa fenêtre.
 */
export const jeton = {
  lire(): string | null {
    const propre = sessionStorage.getItem(CLE_JETON);
    if (propre) return propre;
    const dernier = localStorage.getItem(CLE_JETON);
    if (dernier) sessionStorage.setItem(CLE_JETON, dernier);
    return dernier;
  },
  ecrire(j: string | null): void {
    const ancien = sessionStorage.getItem(CLE_JETON);
    if (j) { sessionStorage.setItem(CLE_JETON, j); localStorage.setItem(CLE_JETON, j); return; }
    sessionStorage.removeItem(CLE_JETON);
    if (localStorage.getItem(CLE_JETON) === ancien) localStorage.removeItem(CLE_JETON);
  },
};

/** « environnement/compagnie » affiché par cette fenêtre, joint à chaque demande. */
let affichee: string | null = null;
export function annoncerAffichage(a: string | null): void { affichee = a; }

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

type Rupture = 'session' | 'compagnie';
const auditeurs = new Set<(r: Rupture) => void>();
/** Prévient quand la fenêtre ne correspond plus à rien : session expirée, ou compagnie changée ailleurs. */
export function surRupture(f: (r: Rupture) => void): void { auditeurs.add(f); }
function signalerRupture(e: unknown): void {
  const statut = e instanceof ErreurMetier ? e.statut : 0;
  if (statut === 401 || statut === 409) auditeurs.forEach((f) => f(statut === 401 ? 'session' : 'compagnie'));
}

export async function requete<T>(chemin: string, corps?: unknown): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(`./api/${chemin}`, {
      method: corps === undefined ? 'GET' : 'POST',
      headers: { ...(corps === undefined ? {} : { 'content-type': 'application/json' }), 'x-jeton': jeton.lire() ?? '', 'x-affichee': affichee ?? '' },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
    });
  } catch {
    throw new ErreurMetier(9000, 'Le serveur Logik ne répond pas. Vérifiez que « npm start » est toujours actif.', 503);
  }
  const contenu = await reponse.json().catch(() => null) as { code?: number; message?: string } | null;
  if (!reponse.ok) {
    const e = new ErreurMetier(contenu?.code ?? 9000, contenu?.message ?? `Erreur ${reponse.status}`, reponse.status);
    signalerRupture(e);
    throw e;
  }
  return contenu as T;
}

export async function appeler<K extends NomAction>(action: K, parametres: Parametres<K>): Promise<Reponse<K>> {
  if (!hote) return requete<Reponse<K>>(`moteur/${action}`, parametres);
  try {
    return hote.executer(action, parametres, jeton.lire(), affichee) as Reponse<K>;
  } catch (e) {
    signalerRupture(e);
    throw e;
  }
}

export async function ouvrirSession(p: { utilisateur: string; environnement: Environnement; compagnie: string }): Promise<void> {
  const session = hote ? hote.ouvrir(p) : await requete<Session>('session', p);
  jeton.ecrire(session.jeton);
}
