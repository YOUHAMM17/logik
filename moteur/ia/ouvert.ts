export interface Champ { type?: string; description?: string; enum?: unknown[]; anyOf?: Champ[]; items?: Champ; properties?: Record<string, Champ> }

/**
 * Un serveur de modèles ouverts impose la forme du JSON sans montrer le schéma au modèle : sans cette liste,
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

/** Isole l'objet JSON d'une réponse, même entourée de texte ou d'un bloc de code. Retourne null s'il n'y en a pas. */
export function extraireJson(texte: string): unknown {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  if (debut === -1 || fin < debut) return null;
  try { return JSON.parse(texte.slice(debut, fin + 1)); } catch { return null; }
}
