import type { NomAction, Parametres, Reponse } from '../index.ts';
import type { Cellule, Filtre, TypeColonne } from '../grilles.ts';
import type { ReponseQuestion, TableauSource } from './contrats.ts';
import { joursEntre } from '../dates.ts';
import { formater, lireMontant } from '../montants.ts';
import { compter } from '../texte.ts';

/** Accès aux données par les mêmes actions que l'interface : les droits de l'utilisateur s'appliquent donc d'office. */
export type Lecteur = <K extends NomAction>(action: K, p: Parametres<K>) => Promise<Reponse<K>>;

const LIMITE = 40;
/** Grilles et rapports consultables par une question. La liste est fermée. */
export const GRILLES_LISIBLES = ['comptes', 'budgets', 'transactions', 'fournisseurs', 'facturesCap', 'decaissements', 'clients', 'facturesCar', 'encaissements', 'employes', 'paies'] as const;
export const RAPPORTS_LISIBLES = ['balance', 'etatResultats', 'bilan', 'agePayer', 'ageRecevoir', 'journalAchats', 'journalVentes', 'journalDecaissements', 'journalEncaissements', 'journalSalaires', 'etatsCompte', 'auxiliaires'] as const;

/** Seul un montant reste numérique : un numéro de facture ne doit jamais s'afficher « 110,69 ». */
const cellule = (v: Cellule | undefined, t: TypeColonne) => (v === undefined ? null : t === 'montant' ? v : String(v));
const genre = (t: TypeColonne) => (t === 'montant' ? 'montant' as const : 'texte' as const);

const LISTE_COURTE = 12;
/**
 * Un filtre mal formé doit se voir. Sur une colonne inconnue, il serait ignoré et tout reviendrait ;
 * avec une valeur inexistante, il rendrait un résultat vide ou complet qui a l'air d'une réponse.
 */
async function controlerFiltres(lire: Lecteur, grille: DemandeLignes['grille'], filtres: Filtre[]): Promise<string[]> {
  if (filtres.length === 0) return [];
  const tout = await lire('grille.lire', { grille, filtres: [], statut: 'tous' });
  const avis: string[] = [];
  for (const f of filtres) {
    const colonne = tout.colonnes.find((c) => c.cle === f.champ);
    if (!colonne) throw new Error(`La colonne « ${f.champ} » n'existe pas. Colonnes possibles : ${tout.colonnes.map((c) => c.cle).join(', ')}`);
    if (colonne.type !== 'texte' || f.operateur === '>=' || f.operateur === '<=') continue;
    const operateur = f.operateur === 'DIFFÉRENT DE' ? '=' : f.operateur;
    if ((await lire('grille.lire', { grille, filtres: [{ ...f, operateur }], statut: 'tous' })).lignes.length > 0) continue;
    const valeurs = [...new Set(tout.lignes.map((l) => String(l.valeurs[f.champ] ?? '')))].filter(Boolean);
    // « Annulé différent de Oui » est juste même si rien n'est annulé : la colonne est alors vide.
    if (valeurs.length === 0) continue;
    avis.push(`Aucun enregistrement n'a la valeur « ${f.valeur} » dans la colonne ${colonne.titre}. ${valeurs.length <= LISTE_COURTE ? `Valeurs présentes : ${valeurs.join(', ')}` : `Exemples de valeurs : ${valeurs.slice(0, 3).join(', ')}`}.`);
  }
  return avis;
}

/** Grilles dont les lignes sont de même nature. Les transactions n'y sont pas : elles mêlent les factures et leurs paiements. */
const ADDITIONNABLES: readonly string[] = ['facturesCap', 'decaissements', 'facturesCar', 'encaissements', 'paies'];

export interface DemandeLignes { grille: (typeof GRILLES_LISIBLES)[number]; filtres?: Filtre[]; tri?: { champ: string; sens: 'asc' | 'desc' }; limite?: number }

export async function lireLignes(lire: Lecteur, p: DemandeLignes): Promise<TableauSource> {
  const avis = await controlerFiltres(lire, p.grille, p.filtres ?? []);
  const r = await lire('grille.lire', { grille: p.grille, filtres: p.filtres ?? [], statut: 'tous', ...(p.tri ? { tri: p.tri } : {}) });
  const critere = (p.filtres ?? []).map((f) => `${r.colonnes.find((c) => c.cle === f.champ)?.titre ?? f.champ} ${f.operateur.toLowerCase()} ${f.valeur}`).join(', ');
  const entier = r.lignes.length > 1 && r.lignes.length <= Math.min(p.limite ?? LIMITE, LIMITE) && ADDITIONNABLES.includes(p.grille);
  return {
    ...(entier ? { totaux: r.colonnes.map((c) => (c.type === 'montant' ? r.lignes.reduce((s, l) => s + Number(l.valeurs[c.cle] ?? 0), 0) : null)) } : {}),
    titre: critere ? `${r.titre} (${critere})` : r.titre, total: r.lignes.length,
    colonnes: r.colonnes.map((c) => ({ titre: c.titre, type: genre(c.type) })),
    lignes: r.lignes.slice(0, Math.min(p.limite ?? LIMITE, LIMITE)).map((l) => r.colonnes.map((c) => cellule(l.valeurs[c.cle], c.type))),
    ...(avis.length ? { avis } : {}),
  };
}

/** Regroupe une grille par colonne : le calcul est fait ici, jamais par le modèle. */
export async function regrouper(lire: Lecteur, p: { grille: DemandeLignes['grille']; par: string; mesure: string; filtres?: Filtre[] }): Promise<TableauSource> {
  const avis = await controlerFiltres(lire, p.grille, p.filtres ?? []);
  const r = await lire('grille.lire', { grille: p.grille, filtres: p.filtres ?? [], statut: 'tous' });
  const [par, mesure] = [p.par, p.mesure].map((cle) => r.colonnes.find((c) => c.cle === cle));
  if (!par || mesure?.type !== 'montant') throw new Error(`Colonnes possibles : ${r.colonnes.map((c) => `${c.cle}${c.type === 'montant' ? ' (montant)' : ''}`).join(', ')}`);
  const groupes = new Map<string, [nombre: number, somme: number]>();
  for (const l of r.lignes) {
    const cle = String(l.valeurs[p.par] ?? '');
    const g = groupes.get(cle) ?? [0, 0];
    groupes.set(cle, [g[0] + 1, g[1] + Number(l.valeurs[p.mesure] ?? 0)]);
  }
  const lignes = [...groupes].map(([k, [n, s]]) => [k, String(n), s]).sort((a, b) => Number(b[2]) - Number(a[2]));
  const critere = (p.filtres ?? []).map((f) => `, ${r.colonnes.find((c) => c.cle === f.champ)?.titre.toLowerCase() ?? f.champ} ${f.operateur.toLowerCase()} ${f.valeur}`).join('');
  return { titre: `${r.titre}, ${mesure.titre.toLowerCase()} par ${par.titre.toLowerCase()}${critere}`, total: lignes.length, colonnes: [{ titre: par.titre, type: 'texte' }, { titre: 'Nombre', type: 'texte' }, { titre: mesure.titre, type: 'montant' }], lignes: lignes.slice(0, LIMITE), ...(avis.length ? { avis } : {}) };
}

export async function lireRapport(lire: Lecteur, p: { rapport: (typeof RAPPORTS_LISIBLES)[number]; dePeriode: string; aPeriode: string; duCompte?: string; auCompte?: string }): Promise<TableauSource> {
  const r = await lire('rapports.produire', { rapport: p.rapport, criteres: { dePeriode: p.dePeriode, aPeriode: p.aPeriode, duCompte: p.duCompte ?? '', auCompte: p.auCompte ?? '' } });
  return {
    titre: `${r.titre}, ${r.sousTitre.toLowerCase()}`, total: r.lignes.length,
    colonnes: r.colonnes.map((c) => ({ titre: c.titre, type: c.type === 'montant' ? 'montant' : c.type === 'pourcent' ? 'pourcent' : 'texte' })),
    lignes: r.lignes.slice(0, 120).map((l) => r.colonnes.map((_, i) => l.valeurs[i] ?? null)),
  };
}

/**
 * Montants cités dans une réponse mais introuvables dans ses sources. Ils peuvent venir d'un calcul
 * du modèle : l'écran les signale, au lieu de les laisser passer pour des faits.
 */
export function montantsSansSource(reponse: string, sources: TableauSource[]): string[] {
  const connus = new Set(sources.flatMap((s) => [...s.lignes.flat(), ...(s.totaux ?? [])]).filter((v): v is number => typeof v === 'number').map(Math.abs));
  const cites = reponse.match(/\d{1,3}(?:[ \u00a0\u202f]\d{3})*,\d{2}(?!\s*%)|\d+,\d{2}(?!\s*%)/g) ?? [];
  return [...new Set(cites)].filter((t) => { const m = lireMontant(t.replace(/\u202f/g, '')); return m !== null && !connus.has(Math.abs(m)); });
}

interface QuestionPrete { cle: string; question: string; metier: string; repondre: (lire: Lecteur, jour: string) => Promise<ReponseQuestion> }

/** Questions auxquelles Logik sait répondre sans IA, par des calculs programmés. */
export const QUESTIONS: QuestionPrete[] = [
  {
    cle: 'recevoir', metier: 'Direction', question: 'Qui nous doit de l\'argent, et depuis quand ?',
    async repondre(lire, jour) {
      const s = await lireLignes(lire, { grille: 'facturesCar', filtres: [{ champ: 'statut', operateur: '=', valeur: 'Ouverte' }], tri: { champ: 'dateDue', sens: 'asc' } });
      const i = (t: string) => s.colonnes.findIndex((c) => c.titre === t);
      const retards = s.lignes.map((l) => ({ nom: String(l[i('Nom')]), jours: joursEntre(String(l[i('Date due')]), jour), solde: Number(l[i('Solde')]) })).filter((x) => x.jours > 0);
      const pire = retards[0];
      return { sources: [s], reponse: pire
        ? `${compter(s.total, 'facture')} de clients ${s.total > 1 ? 'restent ouvertes' : 'reste ouverte'}, dont ${retards.length} en retard. La plus ancienne vient de ${pire.nom} : ${formater(pire.solde)}, en retard de ${compter(pire.jours, 'jour')}.`
        : `${compter(s.total, 'facture')} de clients ${s.total > 1 ? 'restent ouvertes' : 'reste ouverte'}, sans retard.` };
    },
  },
  {
    cle: 'budget', metier: 'Direction', question: 'Quels postes dépassent le rythme de leur budget ?',
    async repondre(lire, jour) {
      const s = await lireRapport(lire, { rapport: 'etatResultats', dePeriode: `${jour.slice(0, 4)}-01`, aPeriode: jour.slice(0, 7) });
      const ecoule = Math.round(((joursEntre(`${jour.slice(0, 4)}-01-01`, jour) + 1) / 365) * 100);
      const depenses = s.lignes.slice(s.lignes.findIndex((l) => l[1] === 'DÉPENSES') + 1).filter((l) => l[0] && Number(l[5]) > ecoule * 100 + 500).sort((a, b) => Number(b[5]) - Number(a[5]));
      return { sources: [s], reponse: depenses.length
        ? `L'année est écoulée à ${ecoule} %. ${depenses.length > 1 ? `${depenses.length} postes ont` : 'Un poste a'} dépassé ce rythme de plus de 5 points${depenses.length > 4 ? '. Les quatre premiers' : ''} : ${depenses.slice(0, 4).map((l) => `${l[1]} (${formater(Number(l[5]))} % du budget)`).join(', ')}.`
        : `L'année est écoulée à ${ecoule} % et aucun poste de dépense ne dépasse ce rythme de plus de 5 points.` };
    },
  },
  {
    cle: 'doublons', metier: 'Comptabilité', question: 'Y a-t-il des factures fournisseurs en double ?',
    async repondre(lire) {
      const r = await lire('grille.lire', { grille: 'facturesCap', statut: 'tous', tri: { champ: 'date', sens: 'asc' } });
      const valides = r.lignes.filter((l) => l.valeurs.statut !== 'Annulée');
      const paires = valides.flatMap((a, i) => valides.slice(i + 1)
        .filter((b) => a.valeurs.fournisseur === b.valeurs.fournisseur && a.valeurs.total === b.valeurs.total && joursEntre(String(a.valeurs.date), String(b.valeurs.date)) <= 15)
        .map((b) => [a, b] as const));
      const colonnes = ['date', 'fournisseur', 'nom', 'noFacture', 'total', 'statut'];
      const source: TableauSource = {
        titre: 'Factures de même fournisseur et de même montant, à 15 jours ou moins', total: paires.length * 2,
        colonnes: colonnes.map((c) => { const d = r.colonnes.find((x) => x.cle === c)!; return { titre: d.titre, type: genre(d.type) }; }),
        lignes: paires.flat().map((l) => colonnes.map((c) => cellule(l.valeurs[c], r.colonnes.find((x) => x.cle === c)!.type))),
      };
      const p = paires[0];
      return { sources: [source], reponse: p
        ? `${compter(paires.length, 'doublon probable')}. ${p[0].valeurs.nom} : les factures ${p[0].valeurs.noFacture} et ${p[1].valeurs.noFacture} portent le même montant, ${formater(Number(p[0].valeurs.total))}. À vérifier avant de payer.`
        : 'Aucun doublon probable : pas deux factures du même fournisseur et du même montant à 15 jours ou moins.' };
    },
  },
  {
    cle: 'decisions', metier: 'Comptabilité', question: "Qu'est-ce qui attend une décision ?",
    async repondre(lire) {
      const a = await lireLignes(lire, { grille: 'facturesCap', filtres: [{ champ: 'statut', operateur: '=', valeur: 'À approuver' }] });
      const e = await lireLignes(lire, { grille: 'encaissements', filtres: [{ champ: 'distribue', operateur: '=', valeur: 'Non' }, { champ: 'annule', operateur: 'DIFFÉRENT DE', valeur: 'Oui' }] });
      return { sources: [a, e], reponse: `${compter(a.total, 'facture')} ${a.total > 1 ? 'attendent' : 'attend'} une approbation. ${e.total ? `${compter(e.total, 'encaissement')} ${e.total > 1 ? 'restent' : 'reste'} à distribuer.` : 'Tous les encaissements sont distribués.'}` };
    },
  },
  {
    cle: 'fournisseurs', metier: 'Direction', question: 'Qui sont nos plus gros fournisseurs ?',
    async repondre(lire) {
      const s = await regrouper(lire, { grille: 'facturesCap', par: 'nom', mesure: 'total', filtres: [{ champ: 'statut', operateur: 'DIFFÉRENT DE', valeur: 'Annulée' }] });
      return { sources: [s], reponse: `Sur les données enregistrées, nos trois plus gros fournisseurs sont ${s.lignes.slice(0, 3).map((l) => `${l[0]} (${formater(Number(l[2]))})`).join(', ')}.` };
    },
  },
  {
    cle: 'paie', metier: 'Ressources humaines', question: 'Combien a coûté la paie ce mois-ci ?',
    async repondre(lire, jour) {
      const s = await lireLignes(lire, { grille: 'paies', filtres: [{ champ: 'periode', operateur: '=', valeur: jour.slice(0, 7) }, { champ: 'annulee', operateur: 'DIFFÉRENT DE', valeur: 'Oui' }] });
      const i = (t: string) => s.colonnes.findIndex((c) => c.titre === t);
      const total = (t: string) => s.lignes.reduce((x, l) => x + Number(l[i(t)]), 0);
      return { sources: [s], reponse: s.total ? `${compter(s.total, 'paie')} ce mois-ci : ${formater(total('Brut'))} de salaires bruts et ${formater(total('Net'))} versés aux employés. Les taux de retenue sont fictifs.` : 'Aucune paie inscrite ce mois-ci.' };
    },
  },
];

const normaliser = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const questionPrete = (texte: string) => QUESTIONS.find((q) => normaliser(q.question) === normaliser(texte));
