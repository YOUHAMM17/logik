import { z } from 'zod';
import type { Demande, DemandeOutils } from '../moteur/ia/demandes.ts';
import { CONSIGNE_TRANSCRIPTION, demandeBilan, demandeBillet, demandeEcarts, demandeFacture, demandeQuestion, demandeRapprochement, demandeTest, demandeTriage } from '../moteur/ia/demandes.ts';
import { demandeEssai, FICHES_ESSAYABLES } from '../moteur/ia/testeur.ts';
import { decrireChamps, extraireJson, type Champ } from '../moteur/ia/ouvert.ts';
import type { AppelOutil, MessageOutil, ReponseRelais, TourQuestion } from '../moteur/ia/relais.ts';

/**
 * Relais du site public vers un modèle ouvert hébergé par Cloudflare (Workers AI).
 * Le site n'envoie jamais de consigne : elles sont ici, le relais ne sert donc qu'aux demandes de Logik.
 * Aucune clé, aucun contenu conservé. Au bout de l'allocation gratuite du jour, les appels sont refusés, jamais facturés.
 */
export interface Env {
  AI: { run: (modele: string, entree: Record<string, unknown>) => Promise<unknown> };
  /** Limite par visiteur, pour qu'un seul ne vide pas l'allocation du jour. */
  DEBIT?: { limit: (p: { key: string }) => Promise<{ success: boolean }> };
}

/** Le site partage l'adresse du relais. S'y ajoutent l'ancienne adresse, le temps du déménagement, et le poste de développement. */
const ORIGINES = /^https:\/\/youhamm17\.github\.io$|^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/;
const TAILLE_MAX = 120_000;
/** Une photo réduite par la page pèse environ 300 Ko ; le base64 en ajoute un tiers. */
const TAILLE_IMAGE = 1_500_000;
const JETONS_MAX = 6_000;

/** Modèles offerts sur le plan gratuit, dans l'ordre d'essai : le second ne sert que si le premier est saturé. */
export const MODELES: Record<string, (reflechir: boolean) => Record<string, unknown>> = {
  '@cf/google/gemma-4-26b-a4b-it': (reflechir) => ({ chat_template_kwargs: { enable_thinking: reflechir } }),
  '@cf/zai-org/glm-4.7-flash': (reflechir) => ({ chat_template_kwargs: { enable_thinking: reflechir } }),
  '@cf/qwen/qwen3.8-27b': (reflechir) => ({ chat_template_kwargs: { enable_thinking: reflechir }, ...(reflechir ? { reasoning_effort: 'low' } : {}) }),
};
const [PRINCIPAL, RELEVE] = Object.keys(MODELES) as [string, string];

/** Choix du banc d'essai. Le site n'en envoie aucun. */
interface Reglage { modele: string | null; reflechir: boolean }

class Refus extends Error {
  constructor(readonly statut: number, message: string) { super(message); }
}

interface Reponse { choices?: { message?: { content?: unknown; tool_calls?: { id?: string; function?: { name?: string; arguments?: unknown } }[] }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
interface Lue { texte: string; appels: AppelOutil[]; modele: string; jetonsEntree: number; jetonsSortie: number }

/** Le numéro interne figure dans le message d'erreur, seul élément stable selon la documentation. */
const estErreur = (e: unknown, ...codes: number[]) => codes.some((c) => new RegExp(`\\b${c}\\b`).test(`${(e as { code?: unknown }).code ?? ''} ${(e as Error).message}`));

async function converser(env: Env, { modele, reflechir }: Reglage, entree: Record<string, unknown>): Promise<Lue> {
  const candidats = modele ? [modele] : [PRINCIPAL, RELEVE];
  for (const [i, m] of candidats.entries()) {
    let r: Reponse;
    try {
      r = await env.AI.run(m, { temperature: 0, max_completion_tokens: JETONS_MAX, ...MODELES[m]!(reflechir), ...entree }) as Reponse;
    } catch (e) {
      if (estErreur(e, 3036)) throw new Refus(429, "L'allocation gratuite du jour est épuisée. Elle se renouvelle chaque soir, à minuit UTC.");
      // Saturé ou trop lent : le modèle de relève prend la demande.
      if (i < candidats.length - 1 && estErreur(e, 3040, 3007, 3008, 5028)) continue;
      console.error(m, (e as Error).message);
      throw new Refus(502, estErreur(e, 3040) ? 'Le modèle est saturé pour le moment. Réessayez dans une minute.' : "Le modèle a répondu par une erreur.");
    }
    const c = r.choices?.[0];
    if (!c?.message) throw new Refus(502, 'Le modèle a renvoyé une réponse illisible.');
    if (c.finish_reason === 'length') throw new Refus(502, "Le modèle n'a pas terminé sa réponse.");
    const { content, tool_calls: appels = [] } = c.message;
    return {
      modele: m, jetonsEntree: r.usage?.prompt_tokens ?? 0, jetonsSortie: r.usage?.completion_tokens ?? 0,
      texte: (typeof content === 'string' ? content : content ? JSON.stringify(content) : '').trim(),
      appels: appels.map((a, n) => ({ id: a.id ?? `appel_${n}`, nom: a.function?.name ?? '', parametres: lireParametres(a.function?.arguments) })),
    };
  }
  throw new Refus(502, 'Aucun modèle disponible.');
}
function lireParametres(brut: unknown): unknown {
  if (typeof brut !== 'string') return brut ?? {};
  try { return JSON.parse(brut); } catch { return {}; }
}

/** Une demande, une réponse contrôlée : forme d'abord, règles de Logik ensuite. */
async function repondre<T>(env: Env, reglage: Reglage, d: Demande<T>): Promise<ReponseRelais<T>> {
  const debut = Date.now();
  const schema = z.toJSONSchema(d.schema);
  const messages = [
    // La plateforme ne garantit pas la forme pour tous les modèles : le schéma figure aussi dans la consigne.
    { role: 'system', content: `${d.consigne}\n\nRéponds seulement par un objet JSON conforme à ce schéma :\n${JSON.stringify(schema)}\n\nSens des champs :\n${decrireChamps(schema as Champ).join('\n')}` },
    { role: 'user', content: d.contenu },
  ];
  const l = await converser(env, reglage, { messages, response_format: { type: 'json_schema', json_schema: { name: d.usage, schema, strict: true } } });
  const lu = d.schema.safeParse(extraireJson(l.texte));
  if (!lu.success) { console.error(d.usage, l.modele, lu.error.issues.slice(0, 3)); throw new Refus(502, "Le modèle n'a pas respecté le format demandé."); }
  const refus = d.valider?.(lu.data);
  if (refus) throw new Refus(502, refus);
  return { donnees: lu.data, appel: { modele: l.modele, date: new Date().toISOString(), dureeMs: Date.now() - debut, jetonsEntree: l.jetonsEntree, jetonsSortie: l.jetonsSortie } };
}

/** Un tour de question. Les outils s'exécutent dans le navigateur, avec les droits de la personne : ici, on ne voit que leurs résultats. */
async function tour(env: Env, reglage: Reglage, d: DemandeOutils<unknown>, echanges: MessageOutil[]): Promise<TourQuestion> {
  const debut = Date.now();
  const messages = [
    { role: 'system', content: d.consigne }, { role: 'user', content: d.contenu },
    ...echanges.map((m) => ('appels' in m
      ? { role: 'assistant', content: m.texte, tool_calls: m.appels.map((a) => ({ id: a.id, type: 'function', function: { name: a.nom, arguments: JSON.stringify(a.parametres) } })) }
      : { role: 'tool', tool_call_id: m.id, content: m.resultat })),
  ];
  const tools = d.outils.map((o) => ({ type: 'function', function: { name: o.name, description: o.description, parameters: z.toJSONSchema(o.entree) } }));
  const { texte, appels, ...l } = await converser(env, reglage, { messages, tools });
  if (!texte && appels.length === 0) throw new Refus(502, "Le modèle n'a rien répondu.");
  return { texte, appels, appel: { ...l, date: new Date().toISOString(), dureeMs: Date.now() - debut } };
}

/** Lit une photo. Le texte revient à la page, qui le soumet ensuite comme n'importe quelle facture. */
async function transcrire(env: Env, reglage: Reglage, image: string): Promise<ReponseRelais<{ texte: string }>> {
  const debut = Date.now();
  const messages = [{ role: 'system', content: CONSIGNE_TRANSCRIPTION }, { role: 'user', content: [{ type: 'image_url', image_url: { url: image } }, { type: 'text', text: 'Transcris cette image.' }] }];
  // Seul le modèle principal voit les images : pas de relève ici.
  const { texte, appels: _a, ...l } = await converser(env, { ...reglage, modele: reglage.modele ?? PRINCIPAL }, { messages });
  if (!texte || /AUCUNE FACTURE/.test(texte)) throw new Refus(422, "Aucune facture lisible sur cette image.");
  return { donnees: { texte }, appel: { ...l, date: new Date().toISOString(), dureeMs: Date.now() - debut } };
}

const court = (max: number) => z.string().trim().min(1).max(max);
const appelOutil = z.object({ id: z.string().max(100), nom: z.string().max(60), parametres: z.unknown() });
const echanges = z.array(z.union([z.object({ texte: z.string().max(20_000), appels: z.array(appelOutil).min(1).max(8) }), z.object({ id: z.string().max(100), resultat: z.string().max(40_000) })])).max(80);
const ENTREES = {
  facture: z.object({
    texte: court(20_000), aujourdhui: z.iso.date(),
    comptes: z.array(z.object({ code: z.string().max(20), nom: z.string().max(120), categorie: z.string().max(60) })).max(300),
    fournisseurs: z.array(z.object({ code: z.string().max(20), nom: z.string().max(120), compteAchat: z.string().max(20) })).max(300),
  }),
  image: z.object({ image: z.string().max(TAILLE_IMAGE).startsWith('data:image/jpeg;base64,') }),
  billet: z.object({ texte: court(10_000) }),
  question: z.object({
    question: court(500), jour: z.iso.date(),
    echanges,
  }),
  essai: z.object({ fiche: z.enum(FICHES_ESSAYABLES.map((f) => f.id)), jour: z.iso.date(), echanges }),
  /** Objets calculés par le moteur : une forme inattendue est refusée plus bas, sans détail. */
  libre: z.looseObject({}),
};

type Traitement = (env: Env, reglage: Reglage, corps: unknown) => Promise<unknown>;
const USAGES: Record<string, Traitement> = {
  saisie: (env, m, c) => repondre(env, m, demandeFacture(ENTREES.facture.parse(c))),
  transcription: (env, m, c) => transcrire(env, m, ENTREES.image.parse(c).image),
  billet: (env, m, c) => repondre(env, m, demandeBillet(ENTREES.billet.parse(c).texte)),
  question: (env, m, c) => {
    const { question, jour, echanges } = ENTREES.question.parse(c);
    return tour(env, m, demandeQuestion(async () => { throw new Error('Lecture impossible ici'); }, question, jour), echanges as MessageOutil[]);
  },
  essai: (env, m, c) => {
    const { fiche, jour, echanges } = ENTREES.essai.parse(c);
    // Les outils décrits ici ne servent qu'à présenter leur forme au modèle : ils s'exécutent dans la page.
    return tour(env, m, demandeEssai(FICHES_ESSAYABLES.find((f) => f.id === fiche)!, jour, null), echanges as MessageOutil[]);
  },
  conciliation: (env, m, c) => repondre(env, m, demandeRapprochement(ENTREES.libre.parse(c) as never)),
  ecarts: (env, m, c) => repondre(env, m, demandeEcarts(ENTREES.libre.parse(c) as never)),
  triage: (env, m, c) => repondre(env, m, demandeTriage(ENTREES.libre.parse(c) as never)),
  generation: (env, m, c) => repondre(env, m, demandeTest(ENTREES.libre.parse(c) as never)),
  bilan: (env, m, c) => repondre(env, m, demandeBilan(ENTREES.libre.parse(c) as never)),
};

export async function traiter(requete: Request, env: Env): Promise<Response> {
  const origine = requete.headers.get('origin');
  const { pathname, searchParams, origin } = new URL(requete.url);
  const permise = origine !== null && (origine === origin || ORIGINES.test(origine));
  const entetes: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin', ...(permise ? { 'access-control-allow-origin': origine, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400' } : {}) };
  const rendre = (statut: number, corps: unknown) => new Response(corps === null ? null : JSON.stringify(corps), { status: statut, headers: entetes });
  if (requete.method === 'OPTIONS') return rendre(204, null);
  if (origine !== null && !permise) return rendre(403, { message: "Ce relais ne sert que le site de Logik." });

  if (requete.method === 'GET' && pathname === '/ia') return rendre(200, { service: 'Logik, relais vers un modèle ouvert', modele: PRINCIPAL });
  const usage = /^\/ia\/([a-z]+)$/.exec(pathname)?.[1];
  const traitement = usage && Object.hasOwn(USAGES, usage) ? USAGES[usage] : undefined;
  if (requete.method !== 'POST' || !traitement) return rendre(404, { message: 'Adresse inconnue.' });

  try {
    // Le banc d'essai peut comparer les modèles de la liste, jamais en désigner un autre.
    const modele = searchParams.get('modele');
    if (modele !== null && !Object.hasOwn(MODELES, modele)) throw new Refus(400, 'Modèle inconnu.');
    const visiteur = requete.headers.get('cf-connecting-ip') ?? 'inconnu';
    if (env.DEBIT && !(await env.DEBIT.limit({ key: visiteur })).success) throw new Refus(429, 'Trop de demandes en une minute. Attendez un instant.');
    const brut = await requete.text();
    if (brut.length > (usage === 'transcription' ? TAILLE_IMAGE : TAILLE_MAX)) throw new Refus(413, 'La demande est trop longue.');
    let corps: unknown;
    try { corps = JSON.parse(brut); } catch { throw new Refus(400, 'La demande est illisible.'); }
    return rendre(200, await traitement(env, { modele, reflechir: searchParams.get('reflexion') === 'oui' }, corps));
  } catch (e) {
    if (e instanceof Refus) return rendre(e.statut, { message: e.message });
    console.error(usage, (e as Error).message);
    return rendre(400, { message: "La demande n'a pas la forme attendue." });
  }
}
