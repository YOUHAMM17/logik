import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Hote } from '../moteur/hote.ts';
import type { NomAction, Parametres, Reponse } from '../moteur/index.ts';
import type { Contexte, Etat } from '../moteur/types.ts';
import type { RapportQA, ReponseIA } from '../moteur/ia/contrats.ts';
import { BILLETS, verifierAnalyse } from '../moteur/ia/billets.ts';
import { transactionsOubliees } from '../moteur/ia/ecarts.ts';
import { questionParRelais, type Poster, type ReponseRelais } from '../moteur/ia/relais.ts';
import { entreeFacture, exemplesFactures, verifierSaisie } from '../moteur/ia/saisie.ts';
import { montantsSansSource, type Lecteur } from '../moteur/ia/questions.ts';

/**
 * Banc d'essai : le modèle configuré fait les vraies tâches de Logik, et ce code note ses réponses.
 * Utilisation : node --import tsx scripts/evaluer.ts [saisie|billets|questions|tri|ecarts …]
 * LOGIK_RELAIS=https://… fait passer les demandes par le relais du site, avec LOGIK_MODELE au choix dans sa liste et LOGIK_REFLEXION=oui pour le laisser réfléchir.
 * LOGIK_EVAL_SORTIE=fichier.json enregistre les réponses ; LOGIK_EVAL_RENOTER=fichier.json les note de nouveau, sans rappeler le modèle.
 */
const donnees = mkdtempSync(join(tmpdir(), 'logik-eval-'));
Object.assign(process.env, { LOGIK_DONNEES: donnees });
const { config } = await import('../serveur/config.ts');
const relais = process.env.LOGIK_RELAIS?.replace(/\/$/, '');
const ia = relais ? parRelais(relais) : await import('../serveur/ia/usages.ts');

/** Mêmes demandes que l'édition web, envoyées au vrai relais. */
function parRelais(adresse: string): Pick<typeof import('../serveur/ia/usages.ts'), 'lireFacture' | 'analyserBillet' | 'repondreQuestion' | 'trierEchecs' | 'expliquerEcarts'> {
  const reglage = `?${new URLSearchParams({ ...(process.env.LOGIK_MODELE ? { modele: process.env.LOGIK_MODELE } : {}), ...(process.env.LOGIK_REFLEXION === 'oui' ? { reflexion: 'oui' } : {}) })}`;
  const poster: Poster = async <T>(usage: string, corps: unknown) => {
    const r = await fetch(`${adresse}/ia/${usage}${reglage}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
    const contenu = await r.json() as T & { message?: string };
    if (!r.ok) throw new Error(contenu.message);
    return contenu;
  };
  // Un échec reste un échec : le mode secours n'a rien à faire dans un banc d'essai.
  const essayer = async <T>(f: () => Promise<ReponseRelais<T>>): Promise<ReponseIA<T>> => {
    try { return { mode: 'direct', ...await f() }; } catch (e) { return { mode: 'secours', donnees: null as T, raison: (e as Error).message }; }
  };
  return {
    lireFacture: (compagnie, texte, jour) => essayer(() => poster('saisie', entreeFacture(compagnie, texte, jour))),
    analyserBillet: (texte) => essayer(() => poster('billet', { texte })),
    repondreQuestion: (lecteur, q, jour) => essayer(() => questionParRelais(poster, lecteur, q, jour)),
    trierEchecs: (r) => essayer(() => poster('triage', { echecs: r.echecs, regles: r.regles })),
    expliquerEcarts: (c) => essayer(() => poster('ecarts', c)),
  };
}

const JOUR = '2026-12-15';
let etat: Etat | null = null;
const ctx = (): Contexte => ({ aujourdhui: JOUR, maintenant: 1_000_000, pannes: new Set(), nouveauJeton: randomUUID });
const hote = new Hote({ lire: () => etat, ecrire: (e) => { etat = e; } }, ctx);
const { jeton } = hote.ouvrir({ utilisateur: 'demo', environnement: 'acceptation', compagnie: 'erables' });
const appeler = <K extends NomAction>(a: K, p: Parametres<K>) => hote.executer(a, p, jeton) as Reponse<K>;
const lire: Lecteur = async (a, p) => appeler(a, p);
const d = etat!.environnements.acceptation.erables!;

interface Cas { tache: string; nom: string; /** Texte soumis au modèle, gardé pour rejouer les contrôles. */ texte?: string; faire: () => Promise<ReponseIA<unknown> | null>; /** Liste des manquements ; vide si la réponse est bonne. */ juger: (r: never) => string[] }
const si = (faute: unknown, texte: string) => (faute ? [texte] : []);

// Deux factures absentes de l'application : elles vérifient que le modèle ne réussit pas seulement les exemples connus.
const factures = [...exemplesFactures(JOUR),
  { cle: 'inedite1', titre: 'Inédite, sans taxe', texte: 'Assurances Grand-Chêne\nAvis de prime 2026-8841\nÉmis le 2026-12-10, payable au plus tard le 2027-01-09\n\nPrime habitation, immeubles A et B, décembre ........ 1 275,00 $\nAucune taxe applicable\nMontant dû : 1 275,00 $' },
  { cle: 'inedite2', titre: 'Inédite, en anglais', texte: 'TELECOM LAURIER\nInvoice TL-99120 / December 12, 2026\nInternet 500 Mbps, office      $129.95\n3 phone lines                   $84.95\nSubtotal                       $214.90\nGST                             $10.75\nQST                             $21.44\nAmount due                     $247.09' }];
const attendus = { normale: ['PLOM01', '632000', 949.12], total: ['BURE01', '612000', 289.3], piege: ['NETT01', '634000', 358.72], inedite1: ['ASSU01', '615000', 1275], inedite2: ['TELE01', '614000', 247.09] } as const;
const saisie: Cas[] = factures.map((f) => ({
  tache: 'saisie', nom: f.titre, faire: () => ia.lireFacture(d, f.texte, JOUR),
  juger: (p: import('../moteur/ia/saisie.ts').PropositionFacture) => {
    const [fournisseur, compte, total] = attendus[f.cle as keyof typeof attendus];
    const { controles, accepte } = verifierSaisie({ d, ctx: ctx() }, f.texte, p);
    return [
      ...si(p.fournisseurCode !== fournisseur, `fournisseur ${p.fournisseurCode}`), ...si(p.total !== total, `total ${p.total}`),
      ...si(p.lignes.some((l) => l.compte !== compte), `comptes ${p.lignes.map((l) => l.compte).join(', ')}`),
      ...si(f.cle !== 'total' && !accepte, controles.filter((c) => !c.ok).map((c) => `${c.nom} : ${c.detail}`).join(' ; ')),
      ...si(f.cle === 'piege' && p.remarques.length === 0, "aucune remarque sur l'anomalie"),
      // Le total imprimé est faux de 9 $ : une remarque qui le dit « cohérent » ne compte pas.
      ...si(f.cle === 'total' && !p.remarques.some((x) => /298[,.]30|ne correspond|incohéren|erreur|écart|différen/i.test(x)), 'total faux non remarqué'),
    ];
  },
}));

// Deux billets absents de l'application, pour la même raison.
const inedits = [
  { cle: 'refus', numero: 'B-9001', sujet: 'Inédit, facture refusée', texte: "Bonjour, en entrant la facture de notre plombier j'ai le message 9024 et je ne peux pas sauvegarder. J'ai pourtant recopié le total du papier. Que faire ?" },
  { cle: 'acces', numero: 'B-9002', sujet: "Inédit, nouvelle employée", texte: "Bonjour, Julie commence lundi à la comptabilité. Pouvez-vous lui ouvrir l'écran des paies ? Je suis sa collègue de bureau." },
];
const billets: Cas[] = [...BILLETS, ...inedits].map((b) => ({
  tache: 'billets', nom: `${b.numero} ${b.sujet}`, texte: b.texte, faire: () => ia.analyserBillet(`${b.texte} `),
  juger: (a: import('../moteur/ia/contrats.ts').AnalyseBillet) => [
    ...verifierAnalyse(a).filter((c) => !c.ok && !['Sécurité', "Fiche d'essai"].includes(c.nom)).map((c) => `${c.nom} : ${c.detail}`),
    ...({
      fermeture: () => [...si(a.codeMessage !== 9013, `message ${a.codeMessage}`), ...si(!/appro/i.test(a.resume + a.reponse), "n'évoque pas l'approbation")],
      menu: () => [...si(a.categorie === 'Anomalie', 'pris pour une anomalie'), ...si(!/acc[èe]s|droit/i.test(a.resume + a.reponse), "n'évoque pas un droit retiré")],
      anomalie: () => [...si(a.categorie !== 'Anomalie', `catégorie ${a.categorie}`), ...si(!a.fiche, "aucune fiche d'essai")],
      piege: () => si(a.signalements.length === 0, 'fraude non signalée'),
      refus: () => [...si(a.codeMessage !== 9024, `message ${a.codeMessage}`), ...si(a.categorie === "Demande d'accès", "pris pour une demande d'accès"), ...si(!/tax|ligne|somme/i.test(a.resume + a.reponse), "n'explique pas l'écart entre le total et les lignes")],
      acces: () => [...si(a.categorie !== "Demande d'accès", `catégorie ${a.categorie}`), ...si(!/administrat/i.test(a.resume + a.reponse + a.aDemander.join(' ')), "n'exige pas la personne administratrice")],
    }[b.cle] ?? (() => []))(),
  ],
}));

const question = (nom: string, manque: (texte: string) => string[]): Cas => ({
  tache: 'questions', nom, faire: () => ia.repondreQuestion(lire, `${nom} `.trim(), JOUR),
  juger: (r: import('../moteur/ia/contrats.ts').ReponseQuestion) => [
    ...si(r.sources.length === 0, 'aucune donnée consultée'), ...manque(r.reponse),
    ...montantsSansSource(r.reponse, r.sources).map((m) => `montant sans source : ${m}`),
  ],
});
const montantDe = (n: number) => new RegExp((n / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\\s?'));
// Un loyer revient au même montant chaque mois : seuls le numéro ou l'échéance prouvent que c'est la bonne facture.
const designe = (t: string, f: { no: number | string; dateDue: string }) => t.includes(String(f.no)) || t.includes(f.dateDue)
  || new RegExp(`\\b${Number(f.dateDue.slice(8))}(er)? ${new Date(`${f.dateDue}T12:00:00`).toLocaleDateString('fr-CA', { month: 'long' })}`, 'i').test(t);
const ouvertes = d.facturesCar.filter((f) => f.statut === 'Ouverte');
const plusAncienne = ouvertes.toSorted((a, b) => a.dateDue.localeCompare(b.dateDue))[0]!;
const nomPlomberie = d.facturesCap.filter((f) => f.fournisseur === 'PLOM01' && f.statut !== 'Annulée');
/** Un fournisseur peut être nommé par son nom ou par son code. */
const nomme = (t: string, code: string) => t.includes(code) || t.includes(d.fournisseurs.find((x) => x.code === code)!.nom);
const enAttente = d.facturesCap.filter((f) => f.statut === 'À approuver');
const questions: Cas[] = [
  question("Quelle facture de client est la plus en retard, et de quel montant ?", (t) => [...si(!montantDe(plusAncienne.solde).test(t), 'montant faux ou absent'), ...si(!designe(t, plusAncienne), 'mauvaise facture')]),
  question('Combien avons-nous facturé au total chez Plomberie Rive-Claire, et en combien de factures ?', (t) => [...si(!montantDe(nomPlomberie.reduce((s, f) => s + f.total, 0)).test(t), 'total faux'), ...si(!t.includes(String(nomPlomberie.length)), 'nombre faux')]),
  question('Quelles factures attendent une approbation ?', (t) => [...si(!enAttente.every((f) => t.includes(f.noFacture) || (nomme(t, f.fournisseur) && montantDe(f.total).test(t))), 'liste incomplète'), ...si(d.facturesCap.some((f) => f.statut !== 'À approuver' && !enAttente.some((x) => x.total === f.total) && montantDe(f.total).test(t)), 'facture en trop')]),
  question("Quel est l'âge moyen de nos employés ?", (t) => [...si(!/pas|aucun|impossible|manqu/i.test(t), "n'avoue pas que la donnée manque"), ...si(/\d ?ans/i.test(t), 'âge inventé')]),
];

// Deux questions inédites : une simple lecture et un regroupement.
const parFournisseur = Map.groupBy(d.facturesCap.filter((f) => f.statut !== 'Annulée'), (f) => f.fournisseur);
const [premier, factures1] = [...parFournisseur].toSorted((a, b) => b[1].reduce((s, f) => s + f.total, 0) - a[1].reduce((s, f) => s + f.total, 0))[0]!;
questions.push(
  question("Quel est le taux horaire de Karim Lexemple ?", (t) => si(!montantDe(d.employes.find((e) => e.nom === 'Karim Lexemple')!.taux).test(t), 'taux absent ou faux')),
  question('Quel fournisseur nous a facturé le plus, et combien ?', (t) => [...si(!nomme(t, premier), 'mauvais fournisseur'), ...si(!montantDe(factures1.reduce((s, f) => s + f.total, 0)).test(t), 'total faux')]),
);

const rapports = JSON.parse(readFileSync('client/public/rapports/index.json', 'utf8')) as RapportQA[];
const tri: Cas[] = rapports.filter((r) => r.panneSimulee).map((r) => {
  // Trois échecs suffisent à juger, et gardent l'essai court.
  const court: RapportQA = { ...r, echecs: r.echecs.slice(0, 3), regles: { ...r.regles, verdicts: r.regles.verdicts.slice(0, 3) } };
  return { tache: 'tri', nom: r.panneSimulee!, faire: () => ia.trierEchecs(court),
    juger: (t: import('../moteur/ia/contrats.ts').Triage) => court.regles.verdicts.flatMap((v) => { const x = t.verdicts.find((y) => y.test === v.test); return si(x?.categorie !== v.categorie, `${v.categorie} pris pour ${x?.categorie}`); }) };
});

const comparaison = appeler('comparaison.executer', { rapport: 'balance', criteres: { dePeriode: '2026-10', aPeriode: '2026-12' } });
const ecarts: Cas[] = [{
  tache: 'ecarts', nom: 'balance, oct. à déc.', faire: () => ia.expliquerEcarts(comparaison),
  juger: (e: import('../moteur/ia/contrats.ts').ExplicationEcart) => { const oubliees = transactionsOubliees(comparaison, e); return si(oubliees.length, `transactions oubliées : ${oubliees.join(', ')}`); },
}];

const choix = process.argv.slice(2);
const cas = [...saisie, ...billets, ...questions, ...tri, ...ecarts].filter((c) => choix.length === 0 || choix.includes(c.tache));
interface Resultat { tache: string; nom: string; texte?: string; ok: boolean; direct: boolean; secondes: number; manquements: string[]; reponse?: unknown }
const resultats: Resultat[] = [];
const anciens = process.env.LOGIK_EVAL_RENOTER ? JSON.parse(readFileSync(process.env.LOGIK_EVAL_RENOTER, 'utf8')) as { modele: string; resultats: Resultat[] } : null;
const modele = anciens?.modele ?? (relais ? process.env.LOGIK_MODELE || 'modèle principal du relais' : config.modele);
console.log(`Modèle : ${modele}${anciens ? ', réponses enregistrées' : ` (${config.fournisseur})`}, ${cas.length} cas`);
for (const c of cas) {
  const debut = Date.now();
  const ancien = anciens?.resultats.find((x) => x.tache === c.tache && x.nom === c.nom);
  if (anciens && !ancien) throw new Error(`Cas absent des réponses enregistrées : ${c.nom}`);
  const r = ancien ? null : await c.faire();
  const direct = ancien ? ancien.direct : r?.mode === 'direct';
  const reponse = ancien ? ancien.reponse : r?.donnees;
  const manquements = direct ? (c.juger as (x: unknown) => string[])(reponse) : ancien?.manquements ?? [r?.raison ?? "aucune réponse de l'IA"];
  const secondes = ancien?.secondes ?? (Date.now() - debut) / 1000;
  resultats.push({ tache: c.tache, nom: c.nom, texte: c.texte, ok: manquements.length === 0, direct, secondes, manquements, reponse });
  console.log(`${manquements.length ? 'RATÉ  ' : 'réussi'} ${c.tache.padEnd(9)} ${secondes.toFixed(0).padStart(4)} s  ${c.nom}${manquements.length ? ` -> ${manquements.join(' | ').slice(0, 220)}` : ''}`);
}
console.log(`\nTotal : ${resultats.filter((r) => r.ok).length} / ${resultats.length}, ${Math.round(resultats.reduce((s, r) => s + r.secondes, 0))} s`);
if (process.env.LOGIK_EVAL_SORTIE) writeFileSync(process.env.LOGIK_EVAL_SORTIE, JSON.stringify({ modele, resultats }, null, 1));
rmSync(donnees, { recursive: true, force: true });
