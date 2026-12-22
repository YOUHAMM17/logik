import { request } from 'node:http';
import { request as requestSecurisee } from 'node:https';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import { z } from 'zod';
import { config } from '../config.ts';

/**
 * Modèle ouvert (Hugging Face, Ollama) servi par Ollama sur ce poste : aucune clé, aucun coût,
 * et les données ne partent pas chez un tiers. Mêmes consignes, mêmes schémas et mêmes contrôles que Claude.
 */
export interface Usage { input_tokens: number; output_tokens: number }
interface AppelOutil { function: { name: string; arguments: unknown } }
interface Message { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_calls?: AppelOutil[]; tool_name?: string }
interface Reponse { model: string; message: Message; done_reason?: string; prompt_eval_count?: number; eval_count?: number }

/** Un premier appel charge le modèle en mémoire : sur un portable sans carte graphique, c'est long. */
const PATIENCE = Number(process.env.LOGIK_PATIENCE_MIN ?? 5) * 60_000;
/** Ollama tronque sans prévenir au-delà de sa fenêtre par défaut, trop courte pour le plan comptable. */
const CONTEXTE = 16_384;

/** `fetch` coupe après 5 minutes sans en-tête, quel que soit le délai demandé ; un poste sans carte graphique peut en demander plus. */
function envoyer(url: string, corps: unknown, signal: AbortSignal): Promise<{ statut: number; texte: string }> {
  return new Promise((ok, echec) => {
    const r = (url.startsWith('https:') ? requestSecurisee : request)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal }, (reponse) => {
      let texte = '';
      reponse.setEncoding('utf8').on('data', (m: string) => { texte += m; }).on('end', () => { ok({ statut: reponse.statusCode ?? 0, texte }); }).on('error', echec);
    });
    r.on('error', echec).end(JSON.stringify(corps));
  });
}

async function converser(corps: Record<string, unknown>): Promise<{ reponse: Reponse; usage: Usage }> {
  let r: { statut: number; texte: string };
  const limite = AbortSignal.timeout(PATIENCE);
  try {
    r = await envoyer(`${config.ollama}/api/chat`, { model: config.modele, stream: false, think: false, options: { temperature: 0, num_ctx: CONTEXTE, num_predict: 4_096 }, ...corps }, limite);
  } catch {
    throw new Error(limite.aborted ? `Le modèle local n'a pas répondu en ${PATIENCE / 60_000} minutes.` : "Ollama ne répond pas. Vérifiez qu'il est démarré sur ce poste.");
  }
  let contenu: unknown;
  try { contenu = JSON.parse(r.texte); } catch { contenu = {}; }
  if (r.statut !== 200) {
    const { error = '' } = contenu as { error?: string };
    throw new Error(r.statut === 404 ? `Le modèle « ${config.modele} » n'est pas installé. Lancez : ollama pull ${config.modele}` : `Ollama a répondu par une erreur ${r.statut}. ${error}`.trim());
  }
  const reponse = contenu as Partial<Reponse> as Reponse;
  if (!reponse.message) throw new Error('Ollama a renvoyé une réponse illisible.');
  const usage = { input_tokens: reponse.prompt_eval_count ?? 0, output_tokens: reponse.eval_count ?? 0 };
  if (usage.input_tokens + usage.output_tokens >= CONTEXTE) throw new Error('La demande dépasse la fenêtre du modèle local : la réponse serait incomplète.');
  if (reponse.done_reason === 'length') throw new Error("Le modèle local n'a pas terminé sa réponse.");
  return { reponse, usage };
}

interface Champ { type?: string; description?: string; enum?: unknown[]; anyOf?: Champ[]; items?: Champ; properties?: Record<string, Champ> }

/**
 * Ollama impose la forme du JSON sans montrer le schéma au modèle : sans cette liste,
 * il remplit chaque champ d'après son seul nom.
 */
export function decrireChamps(c: Champ, chemin = ''): string[] {
  const reel = c.anyOf?.find((x) => x.type !== 'null') ?? c;
  const choix = (reel.enum ?? []).length > 0 && reel.enum!.length <= 8 ? `Un choix parmi : ${reel.enum!.join(', ')}` : '';
  const texte = [c.description, choix].filter(Boolean).join('. ');
  return [
    ...(chemin && texte ? [`- ${chemin} : ${texte}`] : []),
    ...Object.entries(reel.properties ?? {}).flatMap(([nom, x]) => decrireChamps(x, chemin ? `${chemin}.${nom}` : nom)),
    ...(reel.items ? decrireChamps(reel.items, `${chemin}[]`) : []),
  ];
}

export async function demanderLocal<T>(d: { schema: z.ZodType<T>; consigne: string; contenu: string }): Promise<{ donnees: T; modele: string; usages: Usage[] }> {
  const format = z.toJSONSchema(d.schema);
  const { reponse, usage } = await converser({
    messages: [{ role: 'system', content: `${d.consigne}\n\nRéponds par un objet JSON. Sens des champs :\n${decrireChamps(format as Champ).join('\n')}` }, { role: 'user', content: d.contenu }],
    format,
  });
  let brut: unknown;
  try { brut = JSON.parse(reponse.message.content); } catch { throw new Error("Le modèle local n'a pas respecté le format demandé."); }
  const lu = d.schema.safeParse(brut);
  if (!lu.success) throw new Error("Le modèle local n'a pas respecté le format demandé.");
  return { donnees: lu.data, modele: reponse.model, usages: [usage] };
}

export async function consulterLocal(d: { consigne: string; contenu: string; outils: BetaRunnableTool[]; toursMax: number }): Promise<{ texte: string; modele: string; usages: Usage[] }> {
  const messages: Message[] = [{ role: 'system', content: d.consigne }, { role: 'user', content: d.contenu }];
  const tools = d.outils.map((o) => ({ type: 'function', function: { name: o.name, description: 'description' in o ? o.description : '', parameters: 'input_schema' in o ? o.input_schema : {} } }));
  const usages: Usage[] = [];
  for (let tour = 0; tour < d.toursMax; tour++) {
    const { reponse, usage } = await converser({ messages, tools });
    usages.push(usage);
    const appels = reponse.message.tool_calls ?? [];
    if (appels.length === 0) {
      const texte = reponse.message.content.trim();
      if (!texte) throw new Error("Le modèle local n'a rien répondu.");
      return { texte, modele: reponse.model, usages };
    }
    messages.push(reponse.message);
    for (const { function: f } of appels) {
      const outil = d.outils.find((o) => o.name === f.name);
      let content: string;
      // Une erreur retourne au modèle, qui peut corriger sa demande ; elle ne contient jamais la donnée refusée.
      try { content = outil ? String(await outil.run(outil.parse(f.arguments))) : `Erreur : l'outil ${f.name} n'existe pas.`; } catch (e) { content = `Erreur : ${(e as Error).message}`; }
      messages.push({ role: 'tool', tool_name: f.name, content });
    }
  }
  throw new Error("Le modèle local n'a pas conclu après plusieurs consultations.");
}
