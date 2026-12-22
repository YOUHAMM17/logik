import { randomUUID } from 'node:crypto';
import { cpus } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { Hote } from '../moteur/hote.ts';
import type { Contexte, Etat } from '../moteur/types.ts';
import { verifierAnalyse } from '../moteur/ia/billets.ts';
import { montantsSansSource } from '../moteur/ia/questions.ts';
import { verifierSaisie, type PropositionFacture } from '../moteur/ia/saisie.ts';
import type { AnalyseBillet, ReponseQuestion } from '../moteur/ia/contrats.ts';

/**
 * Résume les sorties du banc d'essai pour la page « Banc d'essai des modèles ».
 * Une erreur est « signalée » si l'application la bloque ou l'affiche à l'écran, sans l'aide du corrigé.
 * Utilisation : node --import tsx scripts/resumer-bancs.ts nom=taille=fichier.json …
 */
interface Cas { tache: string; nom: string; ok: boolean; direct: boolean; secondes: number; manquements: string[]; reponse?: unknown; texte?: string }
let etat: Etat | null = null;
const ctx = (): Contexte => ({ aujourdhui: '2026-12-15', maintenant: 1_000_000, pannes: new Set(), nouveauJeton: randomUUID });
new Hote({ lire: () => etat, ecrire: (e) => { etat = e; } }, ctx).ouvrir({ utilisateur: 'demo', environnement: 'acceptation', compagnie: 'erables' });
const d = etat!.environnements.acceptation.erables!;

function signalee(c: Cas): boolean {
  // Réponse écartée par un contrôle, ou jamais arrivée : l'écran annonce le mode secours.
  if (!c.direct) return true;
  if (c.tache === 'saisie') return !verifierSaisie({ d, ctx: ctx() }, '', c.reponse as PropositionFacture).controles.filter((x) => x.nom !== 'Montants présents dans le texte').every((x) => x.ok) || c.manquements.some((m) => m.includes('Absent du texte'));
  if (c.tache === 'billets') return verifierAnalyse(c.reponse as AnalyseBillet, c.texte).some((x) => !x.ok);
  if (c.tache === 'questions') { const r = c.reponse as ReponseQuestion; return r.sources.length === 0 || montantsSansSource(r.reponse, r.sources).length > 0; }
  // Une explication incomplète s'affiche comme telle.
  if (c.tache === 'ecarts') return c.manquements.some((m) => m.startsWith('transactions oubliées'));
  // Le Centre QA affiche toujours le tri par règles à côté, et le désaccord en toutes lettres.
  return c.tache === 'tri';
}
const mediane = (v: number[]) => v.toSorted((a, b) => a - b)[Math.floor(v.length / 2)]!;

const modeles = process.argv.slice(2).map((argument) => {
  const [nom, taille, fichier] = argument.split('=') as [string, string, string];
  const { modele, resultats } = JSON.parse(readFileSync(fichier, 'utf8')) as { modele: string; resultats: Cas[] };
  const cas = resultats.map((c) => ({ tache: c.tache, nom: c.nom, etat: c.ok ? 'juste' : signalee(c) ? 'signalee' : 'inapercue', secondes: Math.round(c.secondes), detail: c.manquements.join(' ; ').slice(0, 260) }));
  return { nom, modele, taille, mediane: Math.round(mediane(cas.map((c) => c.secondes))), cas };
});
const banc = { date: new Date().toISOString().slice(0, 10), poste: `${cpus().length} cœurs, sans carte graphique`, modeles };
writeFileSync('client/src/bancs.json', `${JSON.stringify(banc, null, 1)}\n`);
for (const m of modeles) console.log(m.nom.padEnd(16), ['juste', 'signalee', 'inapercue'].map((e) => `${e} ${m.cas.filter((c) => c.etat === e).length}`).join(', '), `médiane ${m.mediane} s`);
