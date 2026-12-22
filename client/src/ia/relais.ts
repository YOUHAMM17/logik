import { ref } from 'vue';
import type { Appel, Poster } from '../../../moteur/ia/relais.ts';
import { EDITION } from '../api.ts';

/** Adresse du relais vers le modèle, lue au démarrage. Vide : le site fonctionne en mode secours. */
export const relais = ref('');
/** Le prêt de la configuration : une demande faite trop tôt l'attend. */
export const configuration: Promise<void> = EDITION === 'web'
  ? fetch('./relais.json').then(async (r) => { relais.value = r.ok ? ((await r.json()) as { url?: string }).url ?? '' : ''; }).catch(() => undefined)
  : Promise.resolve();

const PATIENCE = 90_000;
export const poster: Poster = async <T>(usage: string, corps: unknown): Promise<T> => {
  let r: Response;
  const limite = AbortSignal.timeout(PATIENCE);
  try {
    r = await fetch(`${relais.value.replace(/\/$/, '')}/ia/${usage}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps), signal: limite });
  } catch {
    throw new Error(limite.aborted ? "Le modèle n'a pas répondu à temps." : "Le relais de l'IA est injoignable.");
  }
  const contenu = await r.json().catch(() => null) as (T & { message?: string }) | null;
  if (!r.ok || !contenu) throw new Error(contenu?.message ?? `Le relais de l'IA a répondu par une erreur ${r.status}.`);
  return contenu;
};

export interface EntreeJournal { date: string; usage: string; mode: string; modele: string; dureeMs: number; jetonsEntree: number; jetonsSortie: number; erreur?: string }
const CLE = 'logik.journalIA';
/** Journal du visiteur, gardé dans son navigateur : ni question ni réponse, seulement la trace de l'appel. */
export const journal = {
  lire(): EntreeJournal[] { try { return JSON.parse(localStorage.getItem(CLE) ?? '[]') as EntreeJournal[]; } catch { return []; } },
  noter(usage: string, appel: Appel | null, erreur?: string): void {
    const e: EntreeJournal = { date: new Date().toISOString(), usage, mode: appel ? 'direct' : 'secours', modele: appel?.modele ?? '-', dureeMs: appel?.dureeMs ?? 0, jetonsEntree: appel?.jetonsEntree ?? 0, jetonsSortie: appel?.jetonsSortie ?? 0, ...(erreur ? { erreur } : {}) };
    try { localStorage.setItem(CLE, JSON.stringify([e, ...journal.lire()].slice(0, 100))); } catch { /* Stockage plein : la réponse compte plus que sa trace. */ }
  },
};
