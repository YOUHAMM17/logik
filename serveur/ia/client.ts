import { createHash } from 'node:crypto';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import type { ReponseIA } from '../../moteur/ia/contrats.ts';
import { config } from '../config.ts';
import { ecrireJson, lireJson } from '../fichiers.ts';

export interface EntreeJournal {
  date: string; usage: string; mode: ReponseIA<unknown>['mode']; modele: string; dureeMs: number;
  jetonsEntree: number; jetonsSortie: number; coutEstime: number; erreur?: string;
}

/** Prix publics en dollars US par million de jetons, relevés en décembre 2026. À revoir si le modèle change. */
const PRIX: Record<string, [entree: number, sortie: number]> = {
  'claude-opus-5-6': [4, 20], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
};

const cheminJournal = () => join(config.donnees, 'ia', 'journal.json');
export const lireJournal = () => lireJson<EntreeJournal[]>(cheminJournal()) ?? [];
const journaliser = (e: EntreeJournal) => ecrireJson(cheminJournal(), [e, ...lireJournal()].slice(0, 200));

let client: Anthropic | null = null;

export interface Demande<T> {
  usage: string;
  schema: z.ZodType<T>;
  consigne: string;
  contenu: string;
  effort: 'low' | 'medium' | 'high';
  /** Contrôle supplémentaire : retourne la raison du refus, ou null si la réponse est recevable. */
  valider?: (reponse: T) => string | null;
  /** Réponse du mode secours ; null si aucune n'existe pour cette demande. */
  secours: () => T | null;
}

function expliquerErreur(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "L'accès à l'IA a été refusé : clé invalide ou expirée.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Ce compte n'a pas accès au modèle demandé.";
  if (e instanceof Anthropic.NotFoundError) return `Le modèle « ${config.modele} » est introuvable.`;
  if (e instanceof Anthropic.RateLimitError) return "Limite d'utilisation de l'IA atteinte.";
  if (e instanceof Anthropic.APIConnectionError) return "Impossible de joindre l'IA : réseau indisponible.";
  if (e instanceof Anthropic.APIError) return `L'IA a répondu par une erreur ${e.status ?? ''}.`;
  return e instanceof Error ? e.message : "Réponse de l'IA inutilisable.";
}

/**
 * Appel unique à l'IA, avec trois niveaux : direct, puis réponse réelle enregistrée
 * pour la même demande, puis mode secours. L'interface affiche toujours lequel a servi.
 */
export async function demander<T>(d: Demande<T>): Promise<ReponseIA<T> | null> {
  const empreinte = createHash('sha256').update(JSON.stringify([d.usage, config.modele, d.consigne, d.contenu])).digest('hex').slice(0, 24);
  const enregistrement = join(config.donnees, 'ia', `${d.usage}-${empreinte}.json`);
  const debut = Date.now();
  let raison = "Aucun accès à l'IA n'est configuré sur ce poste.";

  if (config.ia) {
    try {
      client ??= new Anthropic({ timeout: 90_000, maxRetries: 1 });
      const r = await client.beta.messages.parse({
        model: config.modele,
        max_tokens: 16_000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: d.effort, format: betaZodOutputFormat(d.schema) },
        system: d.consigne,
        messages: [{ role: 'user', content: d.contenu }],
      });
      if (r.stop_reason !== 'end_turn' || !r.parsed_output) throw new Error(`L'IA n'a pas terminé sa réponse (${r.stop_reason}).`);
      const donnees = r.parsed_output as T;
      const refus = d.valider?.(donnees);
      if (refus) throw new Error(refus);
      const [pe, ps] = PRIX[r.model] ?? [0, 0];
      const appel = { modele: r.model, date: new Date().toISOString(), dureeMs: Date.now() - debut, jetonsEntree: r.usage.input_tokens, jetonsSortie: r.usage.output_tokens };
      journaliser({ ...appel, usage: d.usage, mode: 'direct', coutEstime: (appel.jetonsEntree * pe + appel.jetonsSortie * ps) / 1_000_000 });
      ecrireJson(enregistrement, { donnees, appel });
      return { mode: 'direct', donnees, appel };
    } catch (e) {
      raison = expliquerErreur(e);
    }
  }

  const garde = lireJson<Pick<ReponseIA<T>, 'donnees' | 'appel'>>(enregistrement);
  const secours = garde ? null : d.secours();
  const mode = garde ? 'enregistre' : 'secours';
  journaliser({ date: new Date().toISOString(), usage: d.usage, mode, modele: garde?.appel?.modele ?? '-', dureeMs: Date.now() - debut, jetonsEntree: 0, jetonsSortie: 0, coutEstime: 0, ...(config.ia ? { erreur: raison } : {}) });
  if (garde) return { mode: 'enregistre', ...garde, raison };
  return secours === null ? null : { mode: 'secours', donnees: secours, raison };
}
