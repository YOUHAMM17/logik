import type { Campagne, Etat, FicheEssai, ResultatEssai, StatutEssai, Utilisateur } from './types.ts';
import type { BilanCampagne, CategorieEchec, RapportQA } from './ia/contrats.ts';
import { LIBELLES_CATEGORIE } from './ia/contrats.ts';
import { erreur } from './erreurs.ts';
import { ajouterJours } from './dates.ts';
import { FICHES } from './fiches.ts';
import { trouverEcran } from './menus.ts';
import { compter } from './texte.ts';

export const fichesDe = (c: Campagne): FicheEssai[] => [...FICHES, ...c.fichesAjoutees];

export interface Statistiques {
  total: number;
  reussies: number;
  echouees: number;
  bloquees: number;
  aFaire: number;
  auto: number;
  reussiesAuto: number;
  manuel: number;
  /** Fiches couvertes par au moins un test automatisé, exécutées ou non. */
  automatisables: number;
  p1Restantes: number;
  minutesRestantes: number;
  minutesEpargnees: number;
}

export function statistiques(c: Campagne): Statistiques {
  const fiches = fichesDe(c);
  const r = (f: FicheEssai) => c.resultats[f.id];
  const n = (f: (x: FicheEssai) => boolean) => fiches.filter(f).length;
  const minutes = (f: (x: FicheEssai) => boolean) => fiches.filter(f).reduce((s, x) => s + x.minutes, 0);
  return {
    total: fiches.length,
    reussies: n((f) => r(f)?.statut === 'réussi'), echouees: n((f) => r(f)?.statut === 'échoué'), bloquees: n((f) => r(f)?.statut === 'bloqué'), aFaire: n((f) => !r(f)),
    auto: n((f) => r(f)?.mode === 'auto'), reussiesAuto: n((f) => r(f)?.mode === 'auto' && r(f)?.statut === 'réussi'), manuel: n((f) => r(f)?.mode === 'manuel'), automatisables: n((f) => f.tests.length > 0),
    p1Restantes: n((f) => f.priorite === 'P1' && r(f)?.statut !== 'réussi'),
    minutesRestantes: minutes((f) => r(f)?.statut !== 'réussi'),
    minutesEpargnees: minutes((f) => r(f)?.statut === 'réussi' && r(f)?.mode === 'auto'),
  };
}

export interface Avis { verdict: 'prêt' | 'en cours' | 'à risque'; raisons: string[] }

/** Règle de mise en production : aucun échec, et toutes les fiches P1 réussies. L'avis se calcule, il ne se négocie pas. */
export function avis(c: Campagne): Avis {
  const fiches = fichesDe(c);
  const liste = (f: (x: FicheEssai) => boolean) => fiches.filter(f).map((x) => x.id).join(', ');
  const echecs = liste((f) => c.resultats[f.id]?.statut === 'échoué');
  if (echecs) return { verdict: 'à risque', raisons: [`En échec : ${echecs}`] };
  const bloquees = liste((f) => c.resultats[f.id]?.statut === 'bloqué');
  const p1 = liste((f) => f.priorite === 'P1' && !c.resultats[f.id]);
  // On exige une réussite, plutôt que l'absence d'un problème connu.
  if (fiches.every((f) => f.priorite !== 'P1' || c.resultats[f.id]?.statut === 'réussi')) return { verdict: 'prêt', raisons: ['Toutes les fiches P1 sont réussies, sans aucun échec', ...(bloquees ? [`Encore bloquées, sans être P1 : ${bloquees}`] : [])] };
  return { verdict: 'en cours', raisons: [...(p1 ? [`P1 à faire : ${p1}`] : []), ...(bloquees ? [`Bloquées : ${bloquees}`] : [])] };
}

const courante = (etat: Etat): Campagne => {
  const c = etat.campagnes.find((x) => x.fermeeLe === null);
  if (!c) throw erreur('CAMPAGNE_FERMEE');
  return c;
};
const exigerFiche = (c: Campagne, id: string): FicheEssai => {
  const f = fichesDe(c).find((x) => x.id === id);
  if (!f) throw erreur('INTROUVABLE');
  return f;
};

const STATUTS: StatutEssai[] = ['réussi', 'échoué', 'bloqué'];

export function noter(etat: Etat, par: string, date: string, p: { fiche: string; statut: StatutEssai | 'à faire'; note: string }): Campagne {
  const c = courante(etat);
  exigerFiche(c, p.fiche);
  if (p.statut === 'à faire') { delete c.resultats[p.fiche]; return c; }
  if (!STATUTS.includes(p.statut)) throw erreur('INTROUVABLE');
  if (p.statut !== 'réussi' && !p.note.trim()) throw erreur('VIDE', 'Note');
  c.resultats[p.fiche] = { statut: p.statut, mode: 'manuel', par, date, note: p.note.trim() };
  return c;
}

export function attribuer(etat: Etat, p: { fiche: string; utilisateur: string }): Campagne {
  const c = courante(etat);
  exigerFiche(c, p.fiche);
  if (!p.utilisateur) delete c.attributions[p.fiche];
  else if (etat.utilisateurs.some((u) => u.code === p.utilisateur)) c.attributions[p.fiche] = p.utilisateur;
  else throw erreur('INTROUVABLE');
  return c;
}

/**
 * Verse un passage du Centre QA dans la campagne. Seule une régression compte comme un échec ;
 * une session expirée ou un environnement en panne bloque la fiche, sans accuser le logiciel.
 */
export type RapportVersable = Pick<RapportQA, 'date' | 'version' | 'tests' | 'regles'>;
export function importer(etat: Etat, rapport: RapportVersable): { campagne: Campagne; mises: number; conservees: number; incompletes: number } {
  const c = courante(etat);
  // Une exécution ne prouve quelque chose que pour la version qu'elle a testée.
  if (rapport.version !== c.version && !rapport.version?.startsWith(`${c.version}.`)) throw erreur('AUTRE_VERSION', rapport.version ?? 'inconnue', c.version);
  let [mises, conservees, incompletes] = [0, 0, 0];
  for (const f of fichesDe(c)) {
    const siens = rapport.tests.filter((t) => f.tests.includes(t.titre));
    if (siens.length === 0) continue;
    // Le constat d'une personne n'est jamais remplacé par celui d'une machine.
    if (c.resultats[f.id]?.mode === 'manuel') { conservees++; continue; }
    const jugement = juger(siens, rapport.regles.verdicts);
    // Une partie des tests ne suffit pas à déclarer une réussite.
    if (jugement.statut === 'réussi' && f.tests.some((t) => !siens.some((x) => x.titre === t))) { incompletes++; continue; }
    c.resultats[f.id] = { mode: 'auto', par: 'Centre QA', date: rapport.date.slice(0, 10), ...jugement };
    mises++;
  }
  return { campagne: c, mises, conservees, incompletes };
}

const ACCUSENT: CategorieEchec[] = ['REGRESSION', 'INDETERMINE'];
/** Tous les échecs comptent, et le plus grave l'emporte. */
function juger(tests: RapportQA['tests'], verdicts: RapportQA['regles']['verdicts']): Pick<ResultatEssai, 'statut' | 'note'> {
  const echecs = tests.filter((t) => t.statut === 'échoué').map((t) => {
    const v = verdicts.find((x) => x.test === t.titre);
    return { categorie: v?.categorie ?? 'INDETERMINE', justification: v?.justification ?? '' } as const;
  });
  const pire = echecs.find((e) => ACCUSENT.includes(e.categorie)) ?? echecs[0];
  if (pire) return { statut: ACCUSENT.includes(pire.categorie) ? 'échoué' : 'bloqué', note: `${LIBELLES_CATEGORIE[pire.categorie]}. ${pire.justification}`.trim() };
  if (tests.some((t) => t.statut !== 'réussi')) return { statut: 'bloqué', note: "La suite s'est arrêtée avant ce test." };
  return { statut: 'réussi', note: compter(tests.length, 'test automatisé') };
}

export function ajouterFiche(etat: Etat, p: { titre: string; pgm: string; etapes: string[]; resultat: string; origine: string }): FicheEssai {
  const c = courante(etat);
  if (!p.titre.trim()) throw erreur('VIDE', 'Titre');
  if (!trouverEcran(p.pgm)) throw erreur('INTROUVABLE');
  if (c.fichesAjoutees.some((f) => f.titre === p.titre.trim())) throw erreur('EXISTE', p.titre);
  const fiche: FicheEssai = {
    id: `SOU-${String(c.fichesAjoutees.length + 1).padStart(2, '0')}`, pgm: p.pgm, titre: p.titre.trim(), priorite: 'P1', minutes: 15,
    preconditions: `Née du billet ${p.origine}.`, etapes: p.etapes.filter((e) => e.trim()), resultat: p.resultat, tests: [],
  };
  c.fichesAjoutees.push(fiche);
  return fiche;
}

export function cloturer(etat: Etat, date: string, p: { version: string }): Campagne {
  const c = courante(etat);
  if (avis(c).verdict !== 'prêt') throw erreur('CAMPAGNE_INCOMPLETE', avis(c).raisons.join('. '));
  if (!/^\d+(\.\d+){1,3}$/.test(p.version)) throw erreur('VERSION');
  if (new Intl.Collator('fr', { numeric: true }).compare(p.version, c.version) <= 0) throw erreur('VERSION_ANTERIEURE', c.version);
  c.fermeeLe = date;
  const suivante = nouvelle(p.version, date);
  etat.campagnes.unshift(suivante);
  return suivante;
}

const nouvelle = (version: string, ouverteLe: string): Campagne => ({ id: `v${version}`, version, ouverteLe, fermeeLe: null, attributions: {}, resultats: {}, fichesAjoutees: [] });

/** Bilan rédigé par gabarit : sert de secours, et de point de comparaison avec celui de l'IA. */
export function redigerBilan(c: Campagne): BilanCampagne {
  const s = statistiques(c);
  const a = avis(c);
  return {
    titre: `Version ${c.version} : ${a.verdict}`,
    faits: [
      `${compter(s.reussies, 'fiche réussie')} sur ${s.total}, dont ${s.reussiesAuto} par des tests automatisés.`,
      `Environ ${compter(s.minutesEpargnees, 'minute')} d'essais manuels en moins, selon les durées estimées des fiches.`,
    ],
    risques: a.verdict === 'prêt' ? a.raisons.slice(1) : a.raisons,
    recommandation: a.verdict === 'prêt' ? 'La règle de mise en production est respectée.' : a.verdict === 'à risque' ? 'Corriger les fiches en échec avant toute mise en production.' : `Terminer ${s.p1Restantes > 1 ? `les ${s.p1Restantes} fiches P1 restantes` : 'la dernière fiche P1'} avant de décider.`,
  };
}

/** Trois campagnes passées et une en cours, pour montrer la progression de l'automatisation. */
export function semerCampagnes(aujourdhui: string, utilisateurs: Utilisateur[]): Campagne[] {
  /** Un essai ne se confie qu'à une personne qui a accès à l'écran. */
  const testeur = (f: FicheEssai, i: number): string => { const permis = utilisateurs.filter((u) => !u.restrictions.includes(f.pgm)); return permis[i % permis.length]!.code; };
  const jour = (n: number) => ajouterJours(aujourdhui, -n);
  const passee = (version: string, debut: number, fin: number, auto: number): Campagne => ({
    ...nouvelle(version, jour(debut)), fermeeLe: jour(fin),
    resultats: Object.fromEntries(FICHES.map((f, i) => {
      const machine = f.tests.length > 0 && FICHES.slice(0, i).filter((x) => x.tests.length > 0).length < auto;
      return [f.id, { statut: 'réussi', mode: machine ? 'auto' : 'manuel', par: machine ? 'Centre QA' : testeur(f, i), date: jour(fin + (i % 5)), note: '' }];
    })),
  });
  const actuelle = nouvelle('1.3', jour(4));
  FICHES.forEach((f, i) => { if (f.tests.length === 0) actuelle.attributions[f.id] = testeur(f, i); });
  for (const [fiche, n] of [['CAP-06', 3], ['CAR-03', 3], ['GL-05', 2], ['PAI-03', 1]] as const) {
    actuelle.resultats[fiche] = { statut: 'réussi', mode: 'manuel', par: actuelle.attributions[fiche]!, date: jour(n), note: '' };
  }
  return [actuelle, passee('1.2', 52, 38, 9), passee('1.1', 110, 92, 5), passee('1.0', 168, 150, 0)];
}
