import type { TableauSource } from './contrats.ts';
import { formater } from '../montants.ts';

/** Les montants partent vers le modèle déjà mis en forme : il n'a aucune conversion à faire. */
export function presenter(s: TableauSource): string {
  const rendre = (v: string | number | null, i: number) => (v === null ? '' : typeof v === 'number' ? `${formater(v)}${s.colonnes[i]!.type === 'pourcent' ? ' %' : ''}` : v);
  return [...(s.avis ?? []), `${s.titre} : ${s.lignes.length} ligne(s) montrée(s) sur ${s.total}`, s.colonnes.map((c) => c.titre).join(' | '), ...s.lignes.map((l) => l.map(rendre).join(' | ')), ...(s.totaux ? [`Totaux calculés par Logik : ${s.totaux.flatMap((t, i) => (t === null ? [] : [`${s.colonnes[i]!.titre} ${formater(t)}`])).join(' ; ')}`] : [])].join('\n');
}
