import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Fastify from 'fastify';
import statique from '@fastify/static';
import { Hote, lirePannes } from '../moteur/hote.ts';
import { ErreurMetier, erreur } from '../moteur/erreurs.ts';
import { dateLocale } from '../moteur/dates.ts';
import type { Contexte, Environnement, Etat, Panne } from '../moteur/types.ts';
import type { NomAction, Reponse } from '../moteur/index.ts';
import type { Lecteur } from '../moteur/ia/questions.ts';
import type { Comparaison, RapportComparable } from '../moteur/comparaison.ts';
import type { Criteres } from '../moteur/rapports.ts';
import { FICHES } from '../moteur/fiches.ts';
import { config, RACINE } from './config.ts';
import { ecrireJson, lireJson } from './fichiers.ts';
import { lireJournal } from './ia/client.ts';
import { DEFAUTS, FICHES_ESSAYABLES } from '../moteur/ia/testeur.ts';
import { analyserBillet, controlerCode, essayerFiche, expliquerEcarts, genererTest, lireFacture, rapprocher, rediger, repondreQuestion, trierEchecs } from './ia/usages.ts';
import { DOSSIER_QA, etatQA, lancerSuite, lireRapports } from './qa.ts';

/** Seul ce poste peut parler au serveur : il écrit des fichiers et lance des tests. */
const HOTES = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

export function creerApp() {
  const app = Fastify({ bodyLimit: 1_000_000 });
  const cheminEtat = join(config.donnees, 'etat.json');
  let memoire: Etat | null = lireJson<Etat>(cheminEtat);
  const pannes = lirePannes(config.pannes);
  const hote = new Hote(
    { lire: () => memoire, ecrire: (e) => { memoire = e; ecrireJson(cheminEtat, e); } },
    (): Contexte => ({ aujourdhui: config.date ?? dateLocale(), maintenant: Date.now(), pannes, nouveauJeton: randomUUID }),
  );

  app.addHook('onRequest', async (requete) => {
    const origine = requete.headers.origin;
    // Bloque les pages web tierces ouvertes dans le même navigateur (CSRF et réassociation DNS).
    if (!HOTES.test(requete.headers.host ?? '') || (origine && !HOTES.test(origine.replace(/^https?:\/\//, '')))) throw new ErreurMetier(9000, 'Accès local seulement.', 403);
  });
  app.setErrorHandler((e, _requete, reponse) => {
    if (e instanceof ErreurMetier) return reponse.status(e.statut).send({ code: e.code, message: e.message });
    const statut = (e as { statusCode?: number }).statusCode ?? 500;
    if (statut >= 500) console.error(e);
    return reponse.status(statut).send({ code: 9000, message: statut >= 500 ? 'Erreur interne du serveur.' : (e as Error).message });
  });

  const jeton = (r: { headers: Record<string, unknown> }) => String(r.headers['x-jeton'] ?? '') || null;
  const appeler = <T>(r: { headers: Record<string, unknown> }, action: string, p: unknown) => hote.executer(action, p, jeton(r), String(r.headers['x-affichee'] ?? '') || null) as T;
  /** Même règle que le moteur : un écran refusé l'est aussi par l'API. */
  const exigerEcran = (r: { headers: Record<string, unknown> }, pgm: string) => {
    const c = appeler<Reponse<'session.contexte'>>(r, 'session.contexte', {});
    if (c.restrictions.includes(pgm)) throw erreur('DROITS', pgm);
    return c;
  };
  /** Les fonctions qui lancent des processus ou écrivent du code sont réservées à l'administrateur. */
  const exigerAdmin = (r: { headers: Record<string, unknown> }) => {
    const c = appeler<Reponse<'session.contexte'>>(r, 'session.contexte', {});
    if (c.utilisateur.role !== 'admin') throw erreur('DROITS', 'Logik IA');
    return c;
  };

  app.get('/api/sante', async () => ({ pret: true }));
  app.post<{ Body: { utilisateur: string; environnement: Environnement; compagnie: string } }>('/api/session', async (r) => hote.ouvrir(r.body));
  app.post<{ Params: { action: string } }>('/api/moteur/:action', async (r) => {
    // Un résultat automatisé vient d'un vrai rapport de ce serveur, jamais d'un contenu envoyé.
    if (r.params.action === 'campagne.importer') throw erreur('INTROUVABLE');
    return appeler(r, r.params.action, r.body);
  });
  app.post<{ Body: { id: string } }>('/api/qa/verser', async (r) => {
    exigerAdmin(r);
    const rapport = lireRapports().find((x) => x.id === r.body.id);
    if (!rapport) throw erreur('INTROUVABLE');
    return appeler(r, 'campagne.importer', { rapport });
  });

  app.get('/api/ia/journal', async (r) => { exigerAdmin(r); return { disponible: config.ia, modele: config.modele, appels: lireJournal() }; });
  app.post<{ Body: { texte: string } }>('/api/ia/saisie', async (r) => {
    const c = exigerEcran(r, '90.10.101');
    if (typeof r.body.texte !== 'string' || !r.body.texte.trim()) throw erreur('VIDE', 'Texte de la facture');
    if (r.body.texte.length > 20_000) throw new ErreurMetier(9081, 'Le texte dépasse 20 000 caractères.');
    const reponse = await lireFacture(memoire!.environnements[c.environnement][c.compagnie.cle]!, r.body.texte, c.aujourdhui);
    if (!reponse) throw new ErreurMetier(9080, "Le mode secours ne connaît que les trois exemples fournis. Configurez l'accès à l'IA pour lire d'autres factures.");
    return reponse;
  });
  app.post<{ Body: { rapport: RapportComparable; criteres: Criteres } }>('/api/ia/ecarts', async (r) =>
    expliquerEcarts(appeler<Comparaison>(r, 'comparaison.executer', r.body)));
  app.post('/api/ia/conciliation', async (r) => {
    const { pourIA } = appeler<Reponse<'conciliation.lire'>>(r, 'conciliation.lire', {});
    if (!pourIA) throw erreur('RELEVE_AUCUN');
    return rapprocher(pourIA);
  });
  app.post<{ Body: { id: string } }>('/api/ia/triage', async (r) => {
    exigerAdmin(r);
    const rapport = lireRapports().find((x) => x.id === r.body.id);
    if (!rapport) throw erreur('INTROUVABLE');
    return trierEchecs(rapport);
  });
  app.post<{ Body: { fiche: string } }>('/api/ia/generer', async (r) => {
    exigerAdmin(r);
    const fiche = FICHES.find((f) => f.id === r.body.fiche);
    if (!fiche) throw erreur('INTROUVABLE');
    const reponse = await genererTest(fiche);
    if (!reponse) throw new ErreurMetier(9080, "Le mode secours ne connaît que quatre fiches : GL-01, CAP-01, CAP-02 et CAR-01. Configurez l'accès à l'IA pour les autres.");
    return reponse;
  });
  const texteDe = (v: unknown, nom: string, max: number) => {
    if (typeof v !== 'string' || !v.trim()) throw erreur('VIDE', nom);
    if (v.length > max) throw new ErreurMetier(9081, `Le texte dépasse ${max} caractères.`);
    return v.trim();
  };
  app.post<{ Body: { question: string } }>('/api/ia/question', async (r) => {
    const c = exigerEcran(r, '90.10.103');
    // L'IA lit avec la session de la personne : elle ne voit rien de plus qu'elle.
    const lire: Lecteur = async (action, p) => appeler<Reponse<NomAction>>(r, action, p) as Reponse<typeof action>;
    const reponse = await repondreQuestion(lire, texteDe(r.body.question, 'Question', 500), c.aujourdhui);
    if (!reponse) throw new ErreurMetier(9080, "Le mode secours ne répond qu'aux questions proposées. Configurez l'accès à l'IA pour poser les vôtres.");
    return reponse;
  });
  app.post<{ Body: { texte: string } }>('/api/ia/billet', async (r) => {
    exigerEcran(r, '90.10.104');
    const reponse = await analyserBillet(texteDe(r.body.texte, 'Texte du billet', 10_000));
    if (!reponse) throw new ErreurMetier(9080, "Le mode secours ne connaît que les billets d'exemple. Configurez l'accès à l'IA pour en analyser d'autres.");
    return reponse;
  });
  app.post<{ Body: { fiche: string; defaut: string | null } }>('/api/ia/essai', async (r) => {
    const c = exigerEcran(r, '90.20.204');
    const fiche = FICHES_ESSAYABLES.find((f) => f.id === r.body.fiche);
    const defaut = r.body.defaut === null ? null : DEFAUTS.find((x) => x.cle === r.body.defaut)?.cle;
    if (!fiche || defaut === undefined) throw erreur('INTROUVABLE');
    const reponse = await essayerFiche(fiche, c.aujourdhui, defaut);
    if (!reponse) throw new ErreurMetier(9080, "Le testeur IA n'a pas de mode secours. Configurez l'accès à l'IA pour l'utiliser.");
    return reponse;
  });
  app.post<{ Body: { campagne: string } }>('/api/ia/bilan', async (r) => {
    const c = appeler<Reponse<'campagne.lire'>>(r, 'campagne.lire', {}).campagnes.find((x) => x.id === r.body.campagne);
    if (!c) throw erreur('INTROUVABLE');
    return rediger(c);
  });

  app.post<{ Body: { fiche: string; code: string } }>('/api/tests/approuver', async (r) => {
    exigerAdmin(r);
    const fiche = FICHES.find((f) => f.id === r.body.fiche);
    if (!fiche) throw erreur('INTROUVABLE');
    const refus = controlerCode(String(r.body.code)).filter((c) => !c.ok);
    if (refus.length) throw new ErreurMetier(9082, `Test refusé : ${refus.map((c) => `${c.nom}, ${c.detail}`).join(' ; ')}`);
    const dossier = join(RACINE, 'tests/e2e/generes');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, `${fiche.id}.spec.ts`), r.body.code);
    return { fichier: `tests/e2e/generes/${fiche.id}.spec.ts` };
  });
  app.post<{ Body: { panne: Panne | null; fiche: string | null } }>('/api/qa/lancer', async (r) => {
    exigerAdmin(r);
    const panne = r.body.panne ? [...lirePannes(r.body.panne)][0] : null;
    if (panne === undefined) throw erreur('INTROUVABLE');
    if (r.body.fiche && !FICHES.some((f) => f.id === r.body.fiche)) throw erreur('INTROUVABLE');
    return lancerSuite(panne, r.body.fiche ?? null);
  });
  app.get('/api/qa/etat', async (r) => {
    exigerAdmin(r);
    const { erreur: echec, ...etat } = etatQA();
    if (echec && !etat.enCours) throw new ErreurMetier(9083, echec, 500);
    return etat;
  });
  app.get('/api/qa/rapports', async (r) => { exigerAdmin(r); return lireRapports(); });

  mkdirSync(DOSSIER_QA, { recursive: true });
  app.register(statique, { root: DOSSIER_QA, prefix: '/api/qa/captures/', decorateReply: false, allowedPath: (chemin) => chemin.endsWith('.png') });
  const dist = join(RACINE, 'dist');
  if (existsSync(dist)) app.register(statique, { root: dist, prefix: '/' });
  else app.get('/', async (_r, reponse) => reponse.type('text/plain; charset=utf-8').send("L'interface n'est pas construite. Lancez « npm run demo »."));
  return app;
}
