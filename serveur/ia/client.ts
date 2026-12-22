import { createHash } from 'node:crypto';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import type { z } from 'zod';
import type { ReponseIA } from '../../moteur/ia/contrats.ts';
import { config } from '../config.ts';
import { ecrireJson, lireJson } from '../fichiers.ts';
import { consulterLocal, demanderLocal } from './local.ts';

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
const claude = () => (client ??= new Anthropic({ timeout: 90_000, maxRetries: 1 }));
const local = config.fournisseur === 'local';

interface Usage { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
interface Resultat<T> { donnees: T; modele: string; usages: Usage[] }

interface Essai<T> {
  usage: string;
  /** Tout ce qui détermine la réponse : une réponse enregistrée n'est rejouée que pour une demande identique. */
  empreinte: unknown[];
  /** Faux quand la réponse dépend de données qui changent : la rejouer afficherait des chiffres périmés. */
  rejouer: boolean;
  appeler: () => Promise<Resultat<T>>;
  /** Réponse du mode secours ; null si aucune n'existe pour cette demande. */
  secours: () => T | null | Promise<T | null>;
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
 * Passage unique vers l'IA, avec trois niveaux : direct, puis réponse réelle enregistrée
 * pour la même demande, puis mode secours. L'interface affiche toujours lequel a servi.
 */
async function essayer<T>(d: Essai<T>): Promise<ReponseIA<T> | null> {
  const empreinte = createHash('sha256').update(JSON.stringify([d.usage, config.fournisseur, config.modele, ...d.empreinte])).digest('hex').slice(0, 24);
  const enregistrement = join(config.donnees, 'ia', `${d.usage}-${empreinte}.json`);
  const debut = Date.now();
  let raison = "Aucun accès à l'IA n'est configuré sur ce poste.";

  if (config.ia) {
    try {
      const { donnees, modele, usages } = await d.appeler();
      const total = (f: (u: Usage) => number) => usages.reduce((x, u) => x + f(u), 0);
      const [pe, ps] = PRIX[modele] ?? [0, 0];
      const appel = {
        modele, ...(local ? { local } : {}), date: new Date().toISOString(), dureeMs: Date.now() - debut,
        jetonsEntree: total((u) => u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)), jetonsSortie: total((u) => u.output_tokens),
      };
      journaliser({ ...appel, usage: d.usage, mode: 'direct', coutEstime: (appel.jetonsEntree * pe + appel.jetonsSortie * ps) / 1_000_000 });
      if (d.rejouer) ecrireJson(enregistrement, { donnees, appel });
      return { mode: 'direct', donnees, appel };
    } catch (e) {
      raison = expliquerErreur(e);
    }
  }

  const garde = d.rejouer ? lireJson<Pick<ReponseIA<T>, 'donnees' | 'appel'>>(enregistrement) : null;
  const secours = garde ? null : await d.secours();
  const mode = garde ? 'enregistre' : 'secours';
  journaliser({ date: new Date().toISOString(), usage: d.usage, mode, modele: garde?.appel?.modele ?? '-', dureeMs: Date.now() - debut, jetonsEntree: 0, jetonsSortie: 0, coutEstime: 0, ...(config.ia ? { erreur: raison } : {}) });
  if (garde) return { mode: 'enregistre', ...garde, raison };
  return secours === null ? null : { mode: 'secours', donnees: secours, raison };
}

const COMMUN = { max_tokens: 16_000, betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const };

export interface Demande<T> {
  usage: string;
  schema: z.ZodType<T>;
  consigne: string;
  contenu: string;
  effort: 'low' | 'medium' | 'high';
  /** Contrôle supplémentaire : retourne la raison du refus, ou null si la réponse est recevable. */
  valider?: (reponse: T) => string | null;
  secours: () => T | null;
}

/** Une question, une réponse structurée selon un schéma. */
export function demander<T>(d: Demande<T>): Promise<ReponseIA<T> | null> {
  return essayer({
    usage: d.usage, empreinte: [d.consigne, d.contenu], rejouer: true, secours: d.secours,
    async appeler() {
      const controler = (donnees: T): T => { const refus = d.valider?.(donnees); if (refus) throw new Error(refus); return donnees; };
      if (local) { const l = await demanderLocal(d); return { ...l, donnees: controler(l.donnees) }; }
      const r = await claude().beta.messages.parse({
        ...COMMUN, model: config.modele, system: d.consigne, messages: [{ role: 'user', content: d.contenu }],
        output_config: { effort: d.effort, format: betaZodOutputFormat(d.schema) },
      });
      if (r.stop_reason !== 'end_turn' || !r.parsed_output) throw new Error(`L'IA n'a pas terminé sa réponse (${r.stop_reason}).`);
      return { donnees: controler(r.parsed_output as T), modele: r.model, usages: [r.usage] };
    },
  });
}

const TOURS_MAX = 8;

/** L'IA consulte les données par des outils en lecture seule, puis répond en texte. */
export function consulter<T>(d: { usage: string; consigne: string; contenu: string; outils: BetaRunnableTool[]; conclure: (texte: string) => T; secours: Essai<T>['secours'] }): Promise<ReponseIA<T> | null> {
  return essayer({
    usage: d.usage, empreinte: [d.contenu], rejouer: false, secours: d.secours,
    async appeler() {
      if (local) { const { texte, ...l } = await consulterLocal({ ...d, toursMax: TOURS_MAX }); return { ...l, donnees: d.conclure(texte) }; }
      const boucle = claude().beta.messages.toolRunner({
        ...COMMUN, model: config.modele, system: d.consigne, messages: [{ role: 'user', content: d.contenu }],
        output_config: { effort: 'medium' }, tools: d.outils, max_iterations: TOURS_MAX,
      });
      const usages: Usage[] = [];
      for await (const tour of boucle) usages.push(tour.usage);
      const r = await boucle.done();
      const texte = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      if (r.stop_reason !== 'end_turn' || !texte) throw new Error(`L'IA n'a pas terminé sa réponse (${r.stop_reason}).`);
      return { donnees: d.conclure(texte), modele: r.model, usages };
    },
  });
}
