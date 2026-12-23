import type { ReponseIA, ReponseQuestion } from './contrats.ts';
import type { Defaut, FicheEssai } from '../types.ts';
import type { Lecteur } from './questions.ts';
import { demandeEssai, type ConstatEssai, type EtapeEssai } from './testeur.ts';
import { demandeQuestion, type DemandeOutils } from './demandes.ts';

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
async function boucler<T>(poster: Poster, d: DemandeOutils<T>, corps: object): Promise<ReponseRelais<T>> {
  const echanges: MessageOutil[] = [];
  let total: Appel | null = null;
  for (let tour = 0; tour < (d.toursMax ?? TOURS_MAX); tour++) {
    const r = await poster<TourQuestion>(d.usage, { ...corps, echanges });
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
    if (d.fini?.()) return { donnees: d.conclure(''), appel: total };
  }
  throw new Error("Le modèle n'a pas conclu après plusieurs consultations.");
}

export const questionParRelais = (poster: Poster, lire: Lecteur, question: string, jour: string): Promise<ReponseRelais<ReponseQuestion>> =>
  boucler(poster, demandeQuestion(lire, question, jour), { question, jour });

/** Le défaut caché reste dans la page : le relais ne reçoit que le numéro de la fiche. */
export const essaiParRelais = (poster: Poster, fiche: FicheEssai, jour: string, defaut: Defaut | null, surEtape: (e: EtapeEssai) => void): Promise<ReponseRelais<ConstatEssai>> =>
  boucler(poster, demandeEssai(fiche, jour, defaut, surEtape), { fiche: fiche.id, jour });
