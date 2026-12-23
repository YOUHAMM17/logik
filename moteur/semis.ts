import type { Client, Compte, Contexte, DonneesCompagnie, Environnement, Employe, Etat, Fournisseur, GroupeTaxes, Utilisateur } from './types.ts';
import { ajouterJours, joursEntre, periodeDe } from './dates.ts';
import { calculerFacture } from './montants.ts';
import { CONTROLE, ecrire, type Portee } from './ecritures.ts';
import { enregistrerFacture, inscrireFacture, payerEnLot } from './cap.ts';
import { enregistrerPaie } from './paie.ts';
import { semerCampagnes } from './campagne.ts';
import { comparerInstantanes, inscrire } from './audit.ts';
import { encaisser, enregistrerFactureCar } from './car.ts';

/** À incrémenter quand la forme de l'état change : une sauvegarde plus ancienne est alors ressemée. */
export const VERSION_ETAT = 7;

export const COMPAGNIES = [
  { cle: 'erables', nom: "Office d'habitation des Érables (DÉMO)", graine: 1107, echelle: 1 },
  { cle: 'riviere', nom: 'Coopérative de la Rivière-Bleue (DÉMO)', graine: 2204, echelle: 0.4 },
] as const;

export const UTILISATEURS: Utilisateur[] = [
  { code: 'demo', nom: 'Camille Démo', role: 'admin', restrictions: [], actif: true },
  { code: 'commis', nom: 'Alex Commis', role: 'commis', restrictions: ['80.10.162', '80.30.370', '80.50.501', '10.10.103', '10.10.110', '10.20.220', '30.20.202', '30.20.203', '30.20.205', '50.10.101', '50.20.201', '50.20.202', '50.30.301'], actif: true },
  { code: 'gestion', nom: 'Dominique Gestion', role: 'gestionnaire', restrictions: ['80.10.162', '80.50.501'], actif: true },
];

/** Générateur pseudo-aléatoire déterministe : mêmes données à chaque semis, donc tests reproductibles. */
function alea(graine: number): () => number {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const compte = (code: string, nom: string, categorie: Compte['categorie'], groupe: string, actif = true): Compte => ({ code, nom, categorie, groupe, actif });

const PLAN: Compte[] = [
  compte(CONTROLE.banque, 'Banque - compte général', 'Banque', 'Actif à court terme'),
  compte('111200', 'Petite caisse', 'Actif', 'Actif à court terme'),
  compte('112100', 'Dépôts à terme', 'Actif', 'Actif à court terme'),
  compte(CONTROLE.aRecevoir, 'Comptes à recevoir', 'Actif', 'Actif à court terme'),
  compte(CONTROLE.tpsARecevoir, 'TPS à recevoir', 'Actif', 'Actif à court terme'),
  compte(CONTROLE.tvqARecevoir, 'TVQ à recevoir', 'Actif', 'Actif à court terme'),
  compte('114900', "Frais payés d'avance", 'Actif', 'Actif à court terme'),
  compte('121500', 'Terrains', 'Actif', 'Immobilisations'),
  compte('121600', 'Bâtiments', 'Actif', 'Immobilisations'),
  compte('121700', 'Mobilier et équipement', 'Actif', 'Immobilisations'),
  compte(CONTROLE.aPayer, 'Comptes à payer - fournisseurs', 'Passif', 'Passif à court terme'),
  compte('212300', 'Salaires nets à payer', 'Passif', 'Passif à court terme'),
  compte(CONTROLE.retenues, 'Retenues à la source à remettre', 'Passif', 'Passif à court terme'),
  compte(CONTROLE.tpsAPayer, 'TPS à payer', 'Passif', 'Passif à court terme'),
  compte(CONTROLE.tvqAPayer, 'TVQ à payer', 'Passif', 'Passif à court terme'),
  compte('221000', 'Emprunts hypothécaires', 'Passif', 'Passif à long terme'),
  compte(CONTROLE.avoir, 'Avoir accumulé', 'Avoir', 'Avoir'),
  compte('511000', 'Loyers résidentiels', 'Revenu', 'Revenus de location'),
  compte('511500', 'Stationnements', 'Revenu', 'Revenus de location'),
  compte('512000', 'Location de salles', 'Revenu', 'Autres revenus'),
  compte('513000', 'Buanderie', 'Revenu', 'Autres revenus'),
  compte('519000', "Revenus d'intérêts", 'Revenu', 'Autres revenus'),
  compte('611000', 'Salaires', 'Dépense', 'Administration'),
  compte(CONTROLE.chargesSociales, 'Charges sociales', 'Dépense', 'Administration'),
  compte('612000', 'Fournitures de bureau', 'Dépense', 'Administration'),
  compte('613000', 'Honoraires professionnels', 'Dépense', 'Administration'),
  compte('614000', 'Téléphonie et Internet', 'Dépense', 'Administration'),
  compte('615000', 'Assurances', 'Dépense', 'Administration'),
  compte('616000', 'Frais bancaires', 'Dépense', 'Administration'),
  compte('621000', 'Électricité', 'Dépense', 'Énergie'),
  compte('622000', 'Chauffage', 'Dépense', 'Énergie'),
  compte('631000', 'Entretien des bâtiments', 'Dépense', 'Entretien'),
  compte('632000', 'Plomberie', 'Dépense', 'Entretien'),
  compte('633000', 'Déneigement et terrains', 'Dépense', 'Entretien'),
  compte('634000', 'Produits de nettoyage', 'Dépense', 'Entretien'),
  compte('635000', 'Peinture (ancien compte)', 'Dépense', 'Entretien', false),
  compte('641000', 'Taxes municipales', 'Dépense', 'Charges fixes'),
  compte('642000', 'Intérêts hypothécaires', 'Dépense', 'Charges fixes'),
];

const BUDGETS: Record<string, number> = {
  511000: 74_400_000, 511500: 1_800_000, 512000: 900_000, 513000: 720_000, 519000: 240_000,
  611000: 27_000_000, 611500: 2_430_000, 612000: 480_000, 613000: 1_500_000, 614000: 1_080_000, 615000: 3_600_000, 616000: 24_000,
  621000: 5_400_000, 622000: 4_200_000, 631000: 6_000_000, 632000: 3_000_000, 633000: 2_700_000, 634000: 600_000,
  641000: 8_400_000, 642000: 7_800_000,
};

type FournisseurSeme = [code: string, nom: string, type: string, compteAchat: string, taxes: GroupeTaxes, ville: string, mode: 'CH' | 'TEF', actif?: boolean];
const FOURNISSEURS: FournisseurSeme[] = [
  ['PLOM01', 'Plomberie Rive-Claire inc.', 'ENTRETIEN', '632000', 'PARTIELLE', 'Longueuil', 'TEF'],
  ['ELEC01', 'Énergie Boréale', 'SERVICES PUBLICS', '621000', 'PARTIELLE', 'Montréal', 'TEF'],
  ['DENE01', 'Déneigement Flocon-Net', 'ENTRETIEN', '633000', 'PARTIELLE', 'Brossard', 'CH'],
  ['TELE01', 'Télécom Laurier', 'SERVICES PUBLICS', '614000', 'PARTIELLE', 'Québec', 'TEF'],
  ['BURE01', 'Papeterie du Coin', 'GENERAL', '612000', 'PARTIELLE', 'Longueuil', 'CH'],
  ['NETT01', 'Produits Éclat', 'GENERAL', '634000', 'PARTIELLE', 'Laval', 'CH'],
  ['ASSU01', 'Assurances Grand-Chêne', 'GENERAL', '615000', 'AUCUNE', 'Montréal', 'TEF'],
  ['BATI01', 'Rénovations Trois-Pignons', 'ENTRETIEN', '631000', 'PARTIELLE', 'Saint-Lambert', 'CH'],
  ['CHAU01', 'Chauffage Braise et fils', 'SERVICES PUBLICS', '622000', 'PARTIELLE', 'Boucherville', 'TEF'],
  ['COMP01', 'Cabinet Tremblay-Fictif CPA', 'PROFESSIONNEL', '613000', 'PARTIELLE', 'Montréal', 'CH'],
  ['MUNI01', 'Ville de Val-Exemple', 'GENERAL', '641000', 'AUCUNE', 'Val-Exemple', 'TEF'],
  ['PEIN01', 'Peinture Arc-en-Ciel (fermé)', 'ENTRETIEN', '631000', 'PARTIELLE', 'Laval', 'CH', false],
];

type ClientSeme = [code: string, nom: string, compteVente: string, taxes: GroupeTaxes, loyer: number, actif?: boolean];
const CLIENTS: ClientSeme[] = [
  ['IMM-A', 'Immeuble A - 24 logements', '511000', 'AUCUNE', 1_840_000],
  ['IMM-B', 'Immeuble B - 18 logements', '511000', 'AUCUNE', 1_395_000],
  ['IMM-C', 'Immeuble C - 30 logements', '511000', 'AUCUNE', 2_310_000],
  ['STAT01', 'Stationnement municipal Nord', '511500', 'COMPLETE', 145_000],
  ['SALLE1', 'Club de lecture Les Pages', '512000', 'COMPLETE', 22_500],
  ['SALLE2', 'Troupe de théâtre du Quai', '512000', 'COMPLETE', 38_000],
  ['BUAN01', 'Buanderie Mousse et Cie', '513000', 'COMPLETE', 58_000],
  ['ANC001', 'Garderie Les Coccinelles (partie)', '512000', 'COMPLETE', 0, false],
];

const EMPLOYES: [code: string, nom: string, poste: string, taux: number, heures: number, actif?: boolean][] = [
  ['EMP01', 'Noémie Ladémo', 'Directrice générale', 5_200, 7_000],
  ['EMP02', 'Karim Lexemple', 'Technicien comptable', 3_150, 7_000],
  ['EMP03', 'Sophie Duprototype', 'Responsable de la location', 2_980, 7_000],
  ['EMP04', 'Marc Fictif', "Préposé à l'entretien", 2_540, 8_000],
  ['EMP05', 'Linh Spécimen', 'Concierge', 2_280, 6_000],
  ['EMP06', 'Paul Ancien', "Préposé à l'entretien", 2_400, 8_000, false],
];

const RUES = ['rue des Lilas', 'avenue du Parc-Fictif', 'boulevard des Exemples', 'rue Principale', 'chemin du Prototype'];

function semerCompagnie(cle: string, nom: string, graine: number, echelle: number, ctx: Contexte): DonneesCompagnie {
  const hasard = alea(graine);
  const entre = (min: number, max: number) => Math.round((min + hasard() * (max - min)) * echelle);
  const [annee, mois] = ctx.aujourdhui.split('-').map(Number) as [number, number];
  const debut = `${annee - 1}-${String(mois).padStart(2, '0')}-01`;

  const d: DonneesCompagnie = {
    nom,
    comptes: PLAN.map((x) => ({ ...x })),
    periodes: [annee - 1, annee, annee + 1].flatMap((a) => Array.from({ length: 12 }, (_, i) => ({ annee: a, mois: i + 1, ouverte: true }))),
    transactions: [],
    budgets: Object.fromEntries(Object.entries(BUDGETS).map(([k, v]) => [k, Math.round((v * echelle) / 100) * 100])),
    termes: [
      { code: 'NET30', description: 'NET 30 JOURS', jours: 30, actif: true },
      { code: 'NET15', description: 'NET 15 JOURS', jours: 15, actif: true },
      { code: 'RECEP', description: 'SUR RÉCEPTION', jours: 0, actif: true },
      { code: 'NET60', description: 'NET 60 JOURS (ancien)', jours: 60, actif: false },
    ],
    fournisseurs: FOURNISSEURS.map(([code, n, type, compteAchat, taxes, ville, modePaiement, actif = true], i): Fournisseur => ({
      code, nom: n, type, langue: 'Français', contact: '', telephone: `450 555-01${String(i + 10)}`, adresse: `${120 + i * 37}, ${RUES[i % RUES.length]}`, ville,
      province: 'QUÉBEC', codePostal: 'J4A 0A0', courriel: `facturation@${code.toLowerCase()}.example`, terme: i % 4 === 3 ? 'NET15' : 'NET30', taxes, compteAchat, modePaiement,
      noTps: '', noTvq: '', neq: '', actif,
    })),
    facturesCap: [], decaissements: [],
    clients: CLIENTS.map(([code, n, compteVente, taxes, , actif = true], i): Client => ({
      code, nom: n, adresse: `${15 + i * 52}, ${RUES[(i + 2) % RUES.length]}`, ville: 'Longueuil', province: 'QUÉBEC', codePostal: 'J4A 0A0', langue: 'Français',
      telephone: `450 555-01${String(i + 40)}`, courriel: '', contact: '', territoire: 'QUEBEC', compteVente, taxes, terme: 'NET30', actif, creeLe: debut,
    })),
    facturesCar: [], encaissements: [],
    employes: EMPLOYES.map(([code, n, poste, taux, heures, actif = true]): Employe => ({ code, nom: n, poste, taux, heures, embauche: debut, actif })),
    paies: [], releves: [], audit: [],
    prochainNo: { paie: 1, audit: 1, transaction: 1001, factureCap: 501, decaissement: 201, cheque: 3001, factureCar: 11001, lot: 101 },
  };

  const portee: Portee = { d, ctx, session: { jeton: '', utilisateur: 'demo', environnement: 'acceptation', compagnie: cle, creeLe: 0 } };
  const journal = (date: string, description: string, lignes: [string, number][]) => ecrire(portee, {
    date, source: 'JG', reference: '', description,
    lignes: lignes.map(([code, v]) => ({ compte: code, description, debit: Math.max(v, 0), credit: Math.max(-v, 0) })),
  });
  const acheter = (code: string, date: string, montant: number, commentaire: string) => {
    if (date > ctx.aujourdhui) return;
    const f = d.fournisseurs.find((x) => x.code === code)!;
    const lignes = [{ compte: f.compteAchat, commentaire, taxable: true, montant }];
    const { total } = calculerFacture(lignes, f.taxes);
    inscrireFacture(portee, { fournisseur: code, noFacture: `${code.slice(0, 2)}-${date.slice(2, 7).replace('-', '')}${date.slice(8)}`, date, montantTotal: total, lignes }, 'gestion');
  };

  const e = (v: number) => Math.round(v * echelle);
  journal(debut, "Soldes d'ouverture", [
    [CONTROLE.banque, e(18_500_000)], ['112100', e(25_000_000)], ['121500', e(62_000_000)], ['121600', e(410_000_000)], ['121700', e(8_400_000)], ['114900', e(1_000_000)],
    ['221000', -e(298_000_000)], [CONTROLE.avoir, -(e(18_500_000) + e(25_000_000) + e(62_000_000) + e(410_000_000) + e(8_400_000) + e(1_000_000) - e(298_000_000))],
  ]);

  for (let k = 0; k <= 12; k++) {
    const m = new Date(Date.UTC(annee - 1, mois - 1 + k, 1)).toISOString().slice(0, 7);
    const jour = (n: number) => `${m}-${String(n).padStart(2, '0')}`;
    const passe = (n: number) => jour(n) <= ctx.aujourdhui;

    for (const [code, , compteVente, , loyer, actif = true] of CLIENTS) {
      if (!actif || !passe(1)) continue;
      const prix = Math.round((loyer * echelle) / 100) * 100;
      const f = enregistrerFactureCar(portee, { client: code, date: jour(1), lignes: [{ compte: compteVente, commentaire: `${compteVente === '511000' ? 'Loyers' : 'Location'} ${m}`, taxable: true, quantite: 1, prix }] });
      // Deux locataires paient en retard ; le reste est encaissé dans le mois.
      const retard = (code === 'SALLE2' && k >= 9) || (code === 'STAT01' && k >= 11);
      const jourPaie = 4 + Math.floor(hasard() * 12);
      if (!retard && passe(jourPaie)) encaisser(portee, { date: jour(jourPaie), client: code, montant: f.total, factures: [{ no: f.no, montant: f.total }] });
    }

    if (passe(5)) acheter('ELEC01', jour(5), entre(380_000, 520_000), `Électricité ${m}`);
    acheter('TELE01', jour(7), entre(72_000, 81_000), `Téléphonie et Internet ${m}`);
    acheter('CHAU01', jour(8), entre(180_000, 460_000), `Chauffage ${m}`);
    if (k % 2 === 0) acheter('PLOM01', jour(11), entre(85_000, 320_000), 'Réparation de plomberie');
    acheter('BATI01', jour(12), entre(220_000, 640_000), 'Entretien courant');
    if (k % 3 === 0) acheter('BURE01', jour(9), entre(18_000, 46_000), 'Papeterie et cartouches');
    if (k % 3 === 1) acheter('NETT01', jour(10), entre(28_000, 62_000), 'Produits de nettoyage');
    if ([11, 12, 1, 2, 3].includes(Number(m.slice(5)))) acheter('DENE01', jour(14), entre(420_000, 480_000), `Contrat de déneigement ${m}`);
    if (k % 4 === 0) acheter('COMP01', jour(6), entre(240_000, 420_000), 'Honoraires comptables');
    if (k % 6 === 0) acheter('MUNI01', jour(3), entre(3_900_000, 4_200_000), 'Taxes municipales');
    if (k === 1) acheter('ASSU01', jour(2), entre(3_300_000, 3_500_000), 'Prime annuelle');

    for (const [n, jourPaie] of [[0, 13], [1, 27]] as const) {
      if (!passe(jourPaie)) continue;
      enregistrerPaie(portee, { date: jour(jourPaie), heures: EMPLOYES.filter((x) => x[5] !== false).map(([employe, , , , heures], i) => ({
        employe, heures: Math.round((heures * echelle) / 100) * 100, supplementaires: i === 3 && (k + n) % 3 === 0 ? 400 : 0,
      })) });
    }
    if (passe(15)) {
      const interets = e(640_000 - k * 2_100);
      journal(jour(15), `Versement hypothécaire ${m}`, [['642000', interets], ['221000', e(1_150_000) - interets], [CONTROLE.banque, -e(1_150_000)]]);
      const dues = d.facturesCap.filter((f) => f.statut === 'À payer' && f.date < ajouterJours(jour(15), -24) && !(f.fournisseur === 'BATI01' && k >= 11));
      if (dues.length) payerEnLot(portee, { date: jour(15), factures: dues.map((f) => f.no) });
    }
    if (passe(28)) journal(jour(28), `Intérêts bancaires ${m}`, [[CONTROLE.banque, e(19_500)], ['519000', -e(19_500)]]);
  }

  // Écritures récentes servant d'ancrage à la comparaison d'environnements.
  const recent = (n: number) => ajouterJours(ctx.aujourdhui, -n);
  journal(recent(9), ECARTS.inversion, [['633000', 125_000], [CONTROLE.banque, -125_000]]);
  journal(recent(8), ECARTS.manquante, [['615000', 248_000], ['114900', -248_000]]);
  journal(recent(7), ECARTS.compenseeA, [['614000', 41_500], [CONTROLE.banque, -41_500]]);
  journal(recent(7), ECARTS.compenseeB, [['614000', 38_500], [CONTROLE.banque, -38_500]]);

  // Un commis a saisi deux factures au-dessus du seuil : elles attendent l'approbation d'une autre personne.
  const commis: Portee = { ...portee, session: { ...portee.session, utilisateur: 'commis' } };
  const saisir = (fournisseur: string, noFacture: string, date: string, montant: number, commentaire: string) => {
    const avant = structuredClone({ d: { ...d, audit: [] }, utilisateurs: [], campagnes: [] });
    const f = d.fournisseurs.find((x) => x.code === fournisseur)!;
    const lignes = [{ compte: f.compteAchat, commentaire, taxable: true, montant }];
    enregistrerFacture(commis, { fournisseur, noFacture, date, montantTotal: calculerFacture(lignes, f.taxes).total, lignes });
    inscrire(d, { quand: ctx.maintenant - joursEntre(date, ctx.aujourdhui) * 86_400_000, utilisateur: 'commis', pgm: '30.20.201', action: 'facturesCap.enregistrer', changements: comparerInstantanes(avant, { d, utilisateurs: [], campagnes: [] }) });
  };
  // Doublon probable : même fournisseur, même montant, trois jours plus tard, numéro presque identique.
  saisir('BURE01', 'PC-7688', recent(12), 23_745, 'Fournitures de bureau');
  saisir('BURE01', 'PC-7688A', recent(9), 23_745, 'Fournitures de bureau');
  saisir('BATI01', 'BA-4471', recent(3), 875_000, 'Réfection de la toiture, immeuble B');
  saisir('CHAU01', 'CH-0932', recent(2), 612_000, 'Remplacement de la fournaise');

  const limite = periodeDe(ajouterJours(`${ctx.aujourdhui.slice(0, 7)}-01`, -40));
  for (const p of d.periodes) if (`${p.annee}-${String(p.mois).padStart(2, '0')}` < limite) p.ouverte = false;
  return d;
}

const ECARTS = {
  inversion: 'Ajustement - contrat de déneigement',
  manquante: "Régularisation - portion d'assurance",
  compenseeA: 'Téléphonie - immeuble A',
  compenseeB: 'Téléphonie - immeuble B',
};

/**
 * Altère l'environnement de test de trois façons typiques d'une migration :
 * chiffres inversés, transaction manquante, et deux erreurs qui se compensent.
 */
function semerEcarts(d: DonneesCompagnie): void {
  const fixer = (description: string, montant: number) => {
    const t = d.transactions.find((x) => x.description === description)!;
    for (const l of t.lignes) if (l.debit) l.debit = montant; else l.credit = montant;
  };
  fixer(ECARTS.inversion, 152_000);
  fixer(ECARTS.compenseeA, 38_500);
  fixer(ECARTS.compenseeB, 41_500);
  d.transactions = d.transactions.filter((t) => t.description !== ECARTS.manquante);
}

export function semer(ctx: Contexte): Etat {
  // Les pannes ne doivent jamais fausser les données de départ.
  const propre: Contexte = { ...ctx, pannes: new Set() };
  const environnement = (env: Environnement) => Object.fromEntries(COMPAGNIES.map((x) => {
    const d = semerCompagnie(x.cle, x.nom, x.graine, x.echelle, propre);
    if (env === 'test' && x.cle === 'erables') semerEcarts(d);
    return [x.cle, d];
  }));
  return {
    version: VERSION_ETAT,
    semeLe: ctx.aujourdhui,
    environnements: { acceptation: environnement('acceptation'), test: environnement('test') },
    utilisateurs: structuredClone(UTILISATEURS),
    campagnes: semerCampagnes(ctx.aujourdhui, UTILISATEURS),
    sessions: [],
  };
}
