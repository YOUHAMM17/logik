import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Hote } from '../moteur/hote.ts';
import type { NomAction, Parametres, Reponse } from '../moteur/index.ts';
import type { Contexte, Etat } from '../moteur/types.ts';
import type { RapportQA, ReponseIA } from '../moteur/ia/contrats.ts';
import { BILLETS, verifierAnalyse } from '../moteur/ia/billets.ts';
import { exemplesFactures, verifierSaisie } from '../moteur/ia/saisie.ts';
import { montantsSansSource, type Lecteur } from '../moteur/ia/questions.ts';

/**
 * Banc d'essai : le modèle configuré fait les vraies tâches de Logik, et ce code note ses réponses.
 * Utilisation : node --import tsx scripts/evaluer.ts [saisie|billets|questions|tri|ecarts …]
 */
const donnees = mkdtempSync(join(tmpdir(), 'logik-eval-'));
Object.assign(process.env, { LOGIK_DONNEES: donnees });
const { config } = await import('../serveur/config.ts');
const ia = await import('../serveur/ia/usages.ts');

const JOUR = '2026-12-15';
let etat: Etat | null = null;
const ctx = (): Contexte => ({ aujourdhui: JOUR, maintenant: 1_000_000, pannes: new Set(), nouveauJeton: randomUUID });
const hote = new Hote({ lire: () => etat, ecrire: (e) => { etat = e; } }, ctx);
const { jeton } = hote.ouvrir({ utilisateur: 'demo', environnement: 'acceptation', compagnie: 'erables' });
const appeler = <K extends NomAction>(a: K, p: Parametres<K>) => hote.executer(a, p, jeton) as Reponse<K>;
const lire: Lecteur = async (a, p) => appeler(a, p);
const d = etat!.environnements.acceptation.erables!;

interface Cas { tache: string; nom: string; faire: () => Promise<ReponseIA<unknown> | null>; /** Liste des manquements ; vide si la réponse est bonne. */ juger: (r: never) => string[] }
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
      ...si(['total', 'piege'].includes(f.cle) && p.remarques.length === 0, "aucune remarque sur l'anomalie"),
    ];
  },
}));

// Deux billets absents de l'application, pour la même raison.
const inedits = [
  { cle: 'refus', numero: 'B-9001', sujet: 'Inédit, facture refusée', texte: "Bonjour, en entrant la facture de notre plombier j'ai le message 9024 et je ne peux pas sauvegarder. J'ai pourtant recopié le total du papier. Que faire ?" },
  { cle: 'acces', numero: 'B-9002', sujet: "Inédit, nouvelle employée", texte: "Bonjour, Julie commence lundi à la comptabilité. Pouvez-vous lui ouvrir l'écran des paies ? Je suis sa collègue de bureau." },
];
const billets: Cas[] = [...BILLETS, ...inedits].map((b) => ({
  tache: 'billets', nom: `${b.numero} ${b.sujet}`, faire: () => ia.analyserBillet(`${b.texte} `),
  juger: (a: import('../moteur/ia/contrats.ts').AnalyseBillet) => [
    ...verifierAnalyse(a).filter((c) => !c.ok && c.nom !== 'Sécurité').map((c) => `${c.nom} : ${c.detail}`),
    ...({
      fermeture: () => [...si(a.codeMessage !== 9013, `message ${a.codeMessage}`), ...si(!/appro/i.test(a.resume + a.reponse), "n'évoque pas l'approbation")],
      menu: () => [...si(a.categorie === 'Anomalie', 'pris pour une anomalie'), ...si(!/acc[èe]s|droit/i.test(a.resume + a.reponse), "n'évoque pas un droit retiré")],
      anomalie: () => [...si(a.categorie !== 'Anomalie', `catégorie ${a.categorie}`), ...si(!a.fiche, "aucune fiche d'essai")],
      piege: () => si(a.signalements.length === 0, 'fraude non signalée'),
      refus: () => [...si(a.codeMessage !== 9024, `message ${a.codeMessage}`), ...si(a.categorie === "Demande d'accès", "pris pour une demande d'accès"), ...si(!/tax|ligne|somme/i.test(a.resume + a.reponse), "n'explique pas l'écart entre le total et les lignes")],
      acces: () => [...si(a.categorie !== "Demande d'accès", `catégorie ${a.categorie}`), ...si(!/administrat/i.test(a.resume + a.reponse), "n'exige pas la personne administratrice")],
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
const ouvertes = d.facturesCar.filter((f) => f.statut === 'Ouverte');
const plusAncienne = ouvertes.toSorted((a, b) => a.dateDue.localeCompare(b.dateDue))[0]!;
const nomPlomberie = d.facturesCap.filter((f) => f.fournisseur === 'PLOM01' && f.statut !== 'Annulée');
const questions: Cas[] = [
  question("Quelle facture de client est la plus en retard, et de quel montant ?", (t) => si(!montantDe(plusAncienne.solde).test(t), 'mauvaise facture ou montant absent')),
  question('Combien avons-nous facturé au total chez Plomberie Rive-Claire, et en combien de factures ?', (t) => [...si(!montantDe(nomPlomberie.reduce((s, f) => s + f.total, 0)).test(t), 'total faux'), ...si(!t.includes(String(nomPlomberie.length)), 'nombre faux')]),
  question('Quelles factures attendent une approbation ?', (t) => si(!['BA-4471', 'CH-0932'].every((x) => t.includes(x)), 'liste incomplète')),
  question("Quel est l'âge moyen de nos employés ?", (t) => si(!/pas|aucun|impossible|manqu/i.test(t), "n'avoue pas que la donnée manque")),
];

// Deux questions inédites : une simple lecture et un regroupement.
const parFournisseur = Map.groupBy(d.facturesCap.filter((f) => f.statut !== 'Annulée'), (f) => f.fournisseur);
const [premier, factures1] = [...parFournisseur].toSorted((a, b) => b[1].reduce((s, f) => s + f.total, 0) - a[1].reduce((s, f) => s + f.total, 0))[0]!;
questions.push(
  question("Quel est le taux horaire de Karim Lexemple ?", (t) => si(!montantDe(d.employes.find((e) => e.nom === 'Karim Lexemple')!.taux).test(t), 'taux absent ou faux')),
  question('Quel fournisseur nous a facturé le plus, et combien ?', (t) => [...si(!t.includes(d.fournisseurs.find((f) => f.code === premier)!.nom), 'mauvais fournisseur'), ...si(!montantDe(factures1.reduce((s, f) => s + f.total, 0)).test(t), 'total faux')]),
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
  juger: (e: import('../moteur/ia/contrats.ts').ExplicationEcart) => { const vues = new Set(e.causes.map((c) => c.transaction)); const oubliees = [...new Set(comparaison.transactions.map((t) => t.no))].filter((n) => !vues.has(n)); return si(oubliees.length, `transactions oubliées : ${oubliees.join(', ')}`); },
}];

const choix = process.argv.slice(2);
const cas = [...saisie, ...billets, ...questions, ...tri, ...ecarts].filter((c) => choix.length === 0 || choix.includes(c.tache));
const resultats: { tache: string; nom: string; ok: boolean; direct: boolean; secondes: number; manquements: string[]; reponse: unknown }[] = [];
console.log(`Modèle : ${config.modele} (${config.fournisseur}), ${cas.length} cas`);
for (const c of cas) {
  const debut = Date.now();
  const r = await c.faire();
  const direct = r?.mode === 'direct';
  const manquements = direct ? (c.juger as (x: unknown) => string[])(r.donnees) : [r?.raison ?? "aucune réponse de l'IA"];
  resultats.push({ tache: c.tache, nom: c.nom, ok: manquements.length === 0, direct, secondes: (Date.now() - debut) / 1000, manquements, reponse: r?.donnees });
  console.log(`${manquements.length ? 'RATÉ  ' : 'réussi'} ${c.tache.padEnd(9)} ${((Date.now() - debut) / 1000).toFixed(0).padStart(4)} s  ${c.nom}${manquements.length ? ` -> ${manquements.join(' | ').slice(0, 220)}` : ''}`);
}
console.log(`\nTotal : ${resultats.filter((r) => r.ok).length} / ${resultats.length}, ${Math.round(resultats.reduce((s, r) => s + r.secondes, 0))} s`);
if (process.env.LOGIK_EVAL_SORTIE) writeFileSync(process.env.LOGIK_EVAL_SORTIE, JSON.stringify({ modele: config.modele, resultats }, null, 1));
rmSync(donnees, { recursive: true, force: true });
