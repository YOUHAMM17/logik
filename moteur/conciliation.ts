import type { DonneesCompagnie, LigneReleve, Releve } from './types.ts';
import { ajouterJours, estDate, joursEntre, periodeDe } from './dates.ts';
import { CONTROLE, ecrire, exigerCompteActif, type Portee } from './ecritures.ts';
import { erreur } from './erreurs.ts';
import { formater, lireMontant } from './montants.ts';

const somme = <T>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
/** Une banque inscrit un chèque ou un virement quelques jours après le grand livre, rarement avant. */
const FENETRE = 10;

/** Mouvement du compte de banque, vu du grand livre : positif s'il fait entrer de l'argent. */
export interface MouvementBanque { no: number; date: string; source: string; reference: string; description: string; montant: number; renverse?: number }

export function mouvementsBanque(d: DonneesCompagnie, jusqua: string): MouvementBanque[] {
  return d.transactions.filter((t) => t.date <= jusqua).flatMap((t) => {
    const montant = somme(t.lignes.filter((l) => l.compte === CONTROLE.banque), (l) => l.debit - l.credit);
    return montant ? [{ no: t.no, date: t.date, source: t.source, reference: t.reference, description: t.description, montant, ...(t.renverse === undefined ? {} : { renverse: t.renverse }) }] : [];
  });
}

/** Transactions du grand livre absentes de tout relevé jusqu'à celui-ci : chèques et dépôts en circulation. */
export function enCirculation(d: DonneesCompagnie, r: Releve): MouvementBanque[] {
  const debut = `${d.releves[0]!.periode}-01`;
  const vus = new Set(d.releves.filter((x) => x.no <= r.no).flatMap((x) => x.lignes.flatMap((l) => l.transactions)));
  const libres = mouvementsBanque(d, r.fin).filter((m) => m.date >= debut && !vus.has(m.no));
  // Une écriture et son renversement s'annulent : ni l'une ni l'autre ne passera à la banque.
  const nos = new Set(libres.map((m) => m.no));
  const annules = new Set(libres.flatMap((m) => (m.renverse !== undefined && nos.has(m.renverse) ? [m.no, m.renverse] : [])));
  return libres.filter((m) => !annules.has(m.no)).sort((a, b) => a.date.localeCompare(b.date));
}

export interface EtatConciliation { soldeReleve: number; circulation: MouvementBanque[]; soldeAjuste: number; soldeGL: number; ecart: number; restantes: number }

/** Solde du relevé, plus ce qui n'y est pas encore passé, doit égaler le solde du grand livre. */
export function etatConciliation(d: DonneesCompagnie, r: Releve): EtatConciliation {
  const circulation = enCirculation(d, r);
  const soldeAjuste = r.soldeFin + somme(circulation, (m) => m.montant);
  const soldeGL = somme(mouvementsBanque(d, r.fin), (m) => m.montant);
  return { soldeReleve: r.soldeFin, circulation, soldeAjuste, soldeGL, ecart: soldeGL - soldeAjuste, restantes: r.lignes.filter((l) => l.mode === null).length };
}

const nombre = (t: string | undefined) => (t?.trim() ? lireMontant(t.trim()) : 0);

/**
 * Lit un relevé CSV : Date;Description;Retrait;Dépôt;Solde. Le solde est refait ligne par ligne :
 * un fichier tronqué ou modifié ne peut pas entrer.
 */
export function lireReleve(csv: string): Pick<Releve, 'periode' | 'fin' | 'soldeDebut' | 'soldeFin' | 'lignes'> {
  const rangs = csv.trim().split(/\r?\n/).map((l) => l.split(';').map((c) => c.trim().replace(/^"|"$/g, '')));
  if (/date/i.test(rangs[0]?.[0] ?? '')) rangs.shift();
  const [ouverture, ...mouvements] = rangs;
  const soldeDebut = nombre(ouverture?.[4]);
  if (!ouverture || !estDate(ouverture[0]!) || !ouverture[4] || soldeDebut === null || mouvements.length === 0) throw erreur('RELEVE_FORMAT', 1);
  let solde = soldeDebut;
  const lignes = mouvements.map((c, i): LigneReleve => {
    const [date = '', description = '', retrait, depot, affiche] = c;
    const [sortie, entree, attendu] = [nombre(retrait), nombre(depot), nombre(affiche)];
    if (!estDate(date) || !description || sortie === null || entree === null || attendu === null || (sortie === 0) === (entree === 0)) throw erreur('RELEVE_FORMAT', i + 2);
    solde += entree - sortie;
    if (solde !== attendu) throw erreur('RELEVE_SOLDE', i + 2, formater(attendu), formater(solde));
    return { no: i + 1, date, description, montant: entree - sortie, transactions: [], mode: null };
  });
  const periode = periodeDe(lignes[0]!.date);
  if ([ouverture[0]!, ...lignes.map((l) => l.date)].some((x) => periodeDe(x) !== periode)) throw erreur('RELEVE_PERIODE');
  return { periode, fin: finDuMois(periode), soldeDebut, soldeFin: solde, lignes };
}
const finDuMois = (periode: string) => ajouterJours(`${ajouterJours(`${periode}-28`, 4).slice(0, 7)}-01`, -1);

/** Apparie ce qui ne laisse aucun doute : même montant, dates voisines, un numéro de chèque qui tranche au besoin. */
export function apparierExacts(d: DonneesCompagnie, r: Releve): number {
  let trouvees = 0;
  const libres = () => enCirculation(d, r);
  for (const l of r.lignes.filter((x) => x.mode === null)) {
    const candidats = libres().filter((m) => m.montant === l.montant && Math.abs(joursEntre(m.date, l.date)) <= FENETRE);
    const cites = candidats.filter((m) => m.reference && new RegExp(`\\b${m.reference.replace(/\W/g, '\\$&')}\\b`).test(l.description));
    const choix = cites.length === 1 ? cites[0] : candidats.length === 1 ? candidats[0] : undefined;
    if (choix) { Object.assign(l, { transactions: [choix.no], mode: 'exact' }); trouvees++; }
  }
  return trouvees;
}

export interface Groupe { ligne: number; transactions: number[] }
/** Un seul dépôt peut réunir deux ou trois encaissements. Proposé seulement si une seule combinaison convient. */
export function trouverGroupes(d: DonneesCompagnie, r: Releve): Groupe[] {
  const libres = enCirculation(d, r);
  return r.lignes.filter((l) => l.mode === null).flatMap((l) => {
    const proches = libres.filter((m) => Math.sign(m.montant) === Math.sign(l.montant) && Math.abs(joursEntre(m.date, l.date)) <= FENETRE);
    const solutions: number[][] = [];
    for (const [i, a] of proches.entries()) for (const [j, b] of proches.entries()) {
      if (j <= i) continue;
      if (a.montant + b.montant === l.montant) solutions.push([a.no, b.no]);
      for (const c of proches.slice(j + 1)) if (a.montant + b.montant + c.montant === l.montant) solutions.push([a.no, b.no, c.no]);
    }
    return solutions.length === 1 ? [{ ligne: l.no, transactions: solutions[0]! }] : [];
  });
}

/** Un ajustement bancaire touche un revenu ou une dépense. Les autres comptes ont leur propre écran. */
export const estCompteAjustement = (c: { code: string; categorie: string; actif: boolean }) =>
  c.actif && (c.categorie === 'Dépense' || c.categorie === 'Revenu') && !(Object.values(CONTROLE) as string[]).includes(c.code);

export const releveOuvert = (d: DonneesCompagnie): Releve | undefined => d.releves.find((r) => !r.concilie);
function exigerOuvert(d: DonneesCompagnie): Releve {
  const r = releveOuvert(d);
  if (!r) throw erreur('RELEVE_AUCUN');
  return r;
}

export function importerReleve({ d }: Portee, p: { csv: string }): { exacts: number } {
  if (releveOuvert(d)) throw erreur('RELEVE_EN_COURS');
  const lu = lireReleve(p.csv);
  const precedent = d.releves.at(-1);
  if (precedent && (lu.periode <= precedent.periode || lu.soldeDebut !== precedent.soldeFin)) throw erreur('RELEVE_SUITE', precedent.periode, formater(precedent.soldeFin));
  const r: Releve = { no: (precedent?.no ?? 0) + 1, ...lu, concilie: null };
  d.releves.push(r);
  return { exacts: apparierExacts(d, r) };
}

export interface Reglement { ligne: number; transactions: number[]; /** Compte qui reçoit la différence, ou le montant entier sans transaction. */ compte: string | null }

/**
 * Règle une ligne du relevé. Trois cas : les montants concordent ; il reste un écart à inscrire ;
 * ou le grand livre ignorait ce mouvement et une écriture s'ajoute.
 */
export function reglerLigne(portee: Portee, p: Reglement): Releve {
  const { d } = portee;
  const r = exigerOuvert(d);
  const l = r.lignes.find((x) => x.no === p.ligne);
  if (!l || l.mode !== null) throw erreur('RELEVE_LIGNE', p.ligne);
  const libres = enCirculation(d, r);
  const choisies = [...new Set(p.transactions)].map((no) => {
    const m = libres.find((x) => x.no === no);
    if (!m) throw erreur('RELEVE_TRANSACTION', no);
    return m;
  });
  const ecart = l.montant - somme(choisies, (m) => m.montant);
  if (ecart === 0) return Object.assign(l, { transactions: choisies.map((m) => m.no), mode: 'manuel' as const }) && r;
  if (!p.compte) throw erreur('RELEVE_ECART', formater(ecart));
  const compte = exigerCompteActif(d, p.compte);
  if (!estCompteAjustement(compte)) throw erreur('RELEVE_COMPTE', compte.code, compte.nom);
  const description = `Banque - ${l.description}`;
  const t = ecrire(portee, {
    date: l.date, source: 'JG', reference: `REL-${r.no}-${l.no}`, description,
    lignes: [
      { compte: CONTROLE.banque, description, debit: Math.max(ecart, 0), credit: Math.max(-ecart, 0) },
      { compte: compte.code, description, debit: Math.max(-ecart, 0), credit: Math.max(ecart, 0) },
    ],
  });
  Object.assign(l, { transactions: [...choisies.map((m) => m.no), t.no], mode: choisies.length ? 'ecart' : 'ecriture' });
  return r;
}

/** Défait un appariement. Une ligne réglée par une écriture se corrige par renversement, comme partout ailleurs. */
export function detacherLigne({ d }: Portee, p: { ligne: number }): Releve {
  const r = exigerOuvert(d);
  const l = r.lignes.find((x) => x.no === p.ligne);
  if (!l || l.mode === null) throw erreur('RELEVE_LIGNE', p.ligne);
  if (l.mode === 'ecart' || l.mode === 'ecriture') throw erreur('RELEVE_ECRITURE', p.ligne);
  Object.assign(l, { transactions: [], mode: null });
  return r;
}

export function conclureReleve({ d, ctx, session }: Portee): Releve {
  const r = exigerOuvert(d);
  const e = etatConciliation(d, r);
  if (e.restantes || e.ecart) throw erreur('RELEVE_INCOMPLET', e.restantes, formater(e.ecart));
  r.concilie = { par: session.utilisateur, date: ctx.aujourdhui };
  return r;
}

const csv = (cents: number) => (cents ? formater(cents) : '');

/**
 * Relevé fictif d'un mois, bâti à partir du grand livre puis semé des écarts qu'une vraie banque produit :
 * délais, dépôt groupé, paiement pas encore passé, frais, prélèvement inconnu et chiffres inversés.
 */
export function releveExemple(d: DonneesCompagnie, periode: string): string {
  const debut = `${periode}-01`;
  const fin = finDuMois(periode);
  const tous = mouvementsBanque(d, fin);
  const precedent = d.releves.at(-1);
  const soldeDebut = precedent?.soldeFin ?? somme(tous.filter((m) => m.date < debut), (m) => m.montant);
  const mois = tous.filter((m) => m.date >= debut);
  const depots = mois.filter((m) => m.source === 'EN').sort((a, b) => a.montant - b.montant).slice(0, 2);
  const cheque = mois.filter((m) => m.source === 'DE').sort((a, b) => b.montant - a.montant)[0];
  const lignes: [date: string, description: string, montant: number][] = [];
  for (const m of mois) {
    if (m === cheque || depots.includes(m)) continue;
    const interets = m.description.startsWith('Intérêts bancaires');
    lignes.push([
      m.source === 'DE' ? borner(ajouterJours(m.date, 3), fin) : m.date,
      m.source === 'DE' ? `CHQ OU VIREMENT ${m.reference}` : m.source === 'EN' ? 'DEPOT DIRECT' : m.source === 'PA' ? 'PAIE EMPLOYES' : interets ? 'INTERETS CREDITEURS' : 'PAIEMENT PRET HYPOTHEC',
      interets ? inverser(m.montant) : m.montant,
    ]);
  }
  if (depots.length === 2) lignes.push([depots.map((m) => m.date).sort()[1]!, 'DEPOT AU COMPTOIR', depots[0]!.montant + depots[1]!.montant]);
  lignes.push([`${periode}-21`, 'PREL TELECOM LAURIER CELL', -8_622], [fin, 'FRAIS FORFAIT ENTREPRISE', -1_850]);
  lignes.sort((a, b) => a[0].localeCompare(b[0]));
  let solde = soldeDebut;
  return ['Date;Description;Retrait;Dépôt;Solde', `${debut};SOLDE REPORTE;;;${formater(solde)}`,
    ...lignes.map(([date, texte, m]) => { solde += m; return [date, texte, m < 0 ? csv(-m) : '', m > 0 ? csv(m) : '', formater(solde)].join(';'); })].join('\n');
}
const borner = (date: string, fin: string) => (date > fin ? fin : date);
/** 195,00 devient 159,00 : les deux derniers chiffres des dollars sont inversés. */
const inverser = (cents: number) => { const t = String(Math.round(cents / 100)); return Number(t.slice(0, -2) + t.at(-1)! + t.at(-2)!) * 100; };

/** Mois à concilier ensuite : le dernier mois écoulé au départ, puis celui qui suit le dernier relevé. */
export function prochainePeriode(d: DonneesCompagnie, jour: string): string | null {
  const dernier = d.releves.at(-1)?.periode;
  const suivante = dernier ? ajouterJours(`${dernier}-28`, 4).slice(0, 7) : ajouterJours(`${jour.slice(0, 7)}-01`, -1).slice(0, 7);
  return suivante < jour.slice(0, 7) ? suivante : null;
}
