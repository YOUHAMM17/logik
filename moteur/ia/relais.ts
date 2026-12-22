import type { ReponseIA, ReponseQuestion } from './contrats.ts';
import type { Lecteur } from './questions.ts';
import { demandeQuestion } from './demandes.ts';

/** Échanges entre l'édition web et son relais. Le même type sert aux deux côtés. */
export type Appel = NonNullable<ReponseIA<unknown>['appel']>;
export interface ReponseRelais<T> { donnees: T; appel: Appel }
export interface AppelOutil { id: string; nom: string; parametres: unknown }
export type MessageOutil = { texte: string; appels: AppelOutil[] } | { id: string; resultat: string };
export interface TourQuestion { texte: string; appels: AppelOutil[]; appel: Appel }
export type Poster = <T>(usage: string, corps: unknown) => Promise<T>;

const TOURS_MAX = 8;

/**
 * Le modèle demande, la page lit. Les outils tournent là où vivent les données et la session :
 * le relais n'a accès à rien, et une lecture refusée à la personne l'est aussi à l'IA.
 */
export async function questionParRelais(poster: Poster, lire: Lecteur, question: string, jour: string): Promise<ReponseRelais<ReponseQuestion>> {
  const d = demandeQuestion(lire, question, jour);
  const echanges: MessageOutil[] = [];
  let total: Appel | null = null;
  for (let tour = 0; tour < TOURS_MAX; tour++) {
    const r = await poster<TourQuestion>('question', { question, jour, echanges });
    total = total ? { ...r.appel, dureeMs: total.dureeMs + r.appel.dureeMs, jetonsEntree: total.jetonsEntree + r.appel.jetonsEntree, jetonsSortie: total.jetonsSortie + r.appel.jetonsSortie } : r.appel;
    if (r.appels.length === 0) return { donnees: d.conclure(r.texte), appel: total };
    echanges.push({ texte: r.texte, appels: r.appels });
    for (const a of r.appels) {
      const outil = d.outils.find((o) => o.name === a.nom);
      let resultat: string;
      // Une erreur retourne au modèle, qui peut corriger sa demande ; elle ne contient jamais la donnée refusée.
      try { resultat = outil ? await outil.executer(a.parametres) : `Erreur : l'outil ${a.nom} n'existe pas.`; } catch (e) { resultat = `Erreur : ${(e as Error).message}`; }
      echanges.push({ id: a.id, resultat });
    }
  }
  throw new Error("Le modèle n'a pas conclu après plusieurs consultations.");
}
