import type { Campagne, Changement, ChampModifie, DonneesCompagnie, Utilisateur } from './types.ts';
import { formater } from './montants.ts';

export const CONSERVES = 300;
export const LIBELLES_CHAMP: Record<string, string> = {
  code: 'Code', no: 'Numéro', nom: 'Nom', adresse: 'Adresse', ville: 'Ville', codePostal: 'Code postal', telephone: 'Téléphone', courriel: 'Courriel', terme: 'Terme', taxes: 'Groupe de taxes',
  compteAchat: "Compte d'achat", compteVente: 'Compte de vente', actif: 'Actif', noTps: 'No TPS', noTvq: 'No TVQ', categorie: 'Catégorie', groupe: 'Groupe', ouverte: 'Ouverte', budget: 'Budget annuel',
  date: 'Date', dateDue: 'Date due', periode: 'Période', source: 'Source', reference: 'Référence', description: 'Description', lignes: 'Lignes', renverse: 'Transaction renversée', creePar: 'Saisie par',
  fournisseur: 'Fournisseur', client: 'Client', noFacture: 'No facture', commentaire: 'Commentaire', remarque: 'Remarque', sousTotal: 'Sous-total', tps: 'TPS', tvq: 'TVQ', total: 'Total', solde: 'Solde', statut: 'Statut',
  transaction: 'Transaction GL', approbation: 'Approbation', motifRefus: 'Motif du refus', noPaiement: 'No paiement', montant: 'Montant', factures: 'Factures', annule: 'Annulé', annulee: 'Annulée', lot: 'Lot', type: 'Type',
  poste: 'Poste', taux: 'Taux horaire', heures: 'Heures', embauche: "Date d'embauche", brut: 'Brut', retenues: 'Retenues', net: 'Net', chargesEmployeur: "Charges de l'employeur", role: 'Rôle', restrictions: 'Écrans refusés', compte: 'Compte',
  modePaiement: 'Mode de paiement', neq: 'NEQ', langue: 'Langue', contact: 'Contact', province: 'Province', territoire: 'Territoire', creeLe: 'Créé le',
  soldeFin: 'Solde du relevé', lignesReglees: 'Lignes réglées', concilie: 'Concilié par',
  version: 'Version', ouverteLe: 'Ouverte le', fermeeLe: 'Fermée le', fichesAjoutees: 'Fiches ajoutées', essai: 'Essai', testeur: 'Testeur', mode: 'Mode', par: 'Constaté par', note: 'Note',
};
/** Champs exprimés en cents, à présenter comme des montants. */
const MONETAIRES = new Set(['total', 'solde', 'montant', 'sousTotal', 'tps', 'tvq', 'taux', 'brut', 'net', 'retenues', 'chargesEmployeur', 'budget', 'heures', 'soldeFin', 'prix', 'debit', 'credit']);

type Objet = Record<string, unknown>;
interface Suivi { objet: string; cle: string; liste: (v: Instantane) => Objet[] }
export interface Instantane { d: DonneesCompagnie; utilisateurs: Utilisateur[]; campagnes: Campagne[] }

const de = (nom: keyof DonneesCompagnie) => (v: Instantane) => v.d[nom] as unknown as Objet[];
const SUIVIS: Suivi[] = [
  { objet: 'Compte GL', cle: 'code', liste: de('comptes') },
  { objet: 'Période', cle: 'periode', liste: (v) => v.d.periodes.map((p) => ({ periode: `${p.annee}-${String(p.mois).padStart(2, '0')}`, ouverte: p.ouverte })) },
  { objet: 'Budget', cle: 'compte', liste: (v) => Object.entries(v.d.budgets).map(([compte, budget]) => ({ compte, budget })) },
  { objet: 'Transaction GL', cle: 'no', liste: de('transactions') },
  { objet: 'Fournisseur', cle: 'code', liste: de('fournisseurs') },
  { objet: 'Facture fournisseur', cle: 'no', liste: de('facturesCap') },
  { objet: 'Décaissement', cle: 'no', liste: de('decaissements') },
  { objet: 'Client', cle: 'code', liste: de('clients') },
  { objet: 'Facture client', cle: 'no', liste: de('facturesCar') },
  { objet: 'Encaissement', cle: 'lot', liste: de('encaissements') },
  { objet: 'Employé', cle: 'code', liste: de('employes') },
  { objet: 'Paie', cle: 'no', liste: de('paies') },
  { objet: 'Relevé bancaire', cle: 'no', liste: (v) => v.d.releves.map((r) => ({ no: r.no, periode: r.periode, soldeFin: r.soldeFin, lignesReglees: `${r.lignes.filter((l) => l.mode).length} sur ${r.lignes.length}`, concilie: r.concilie })) },
  { objet: 'Utilisateur', cle: 'code', liste: (v) => v.utilisateurs as unknown as Objet[] },
  { objet: 'Campagne', cle: 'version', liste: (v) => v.campagnes.map(({ version, ouverteLe, fermeeLe, fichesAjoutees }) => ({ version, ouverteLe, fermeeLe, fichesAjoutees: fichesAjoutees.map((f) => `${f.id} ${f.titre}`) })) },
  { objet: 'Essai', cle: 'essai', liste: (v) => v.campagnes.flatMap((c) => [...new Set([...Object.keys(c.resultats), ...Object.keys(c.attributions)])].map((f) => ({ essai: `${c.version} ${f}`, testeur: c.attributions[f], ...c.resultats[f] }))) },
];
/** Partagés par toutes les compagnies et les deux environnements : leur trace doit l'être aussi. */
export const COMMUNS = ['Utilisateur', 'Campagne', 'Essai'];

const NATURES: Record<string, string> = { annuler: 'annulation', refuser: 'refus', approuver: 'approbation', detruire: 'destruction', payer: 'paiement', importer: 'versement', cloturer: 'fermeture', fermer: 'fermeture', conclure: 'conciliation' };
function natureDe(action: string, changements: Changement[]): string {
  return NATURES[action.split('.').at(-1)!] ?? (changements.every((c) => c.genre === 'modification') ? 'modification' : 'création');
}

/** « 611000 débit 1 234,56 » : de quoi comprendre une ligne sans ouvrir la fiche. */
function resumerLigne(o: Objet): string {
  const m = (cle: string, titre: string) => (typeof o[cle] === 'number' && o[cle] ? [`${titre}${formater(o[cle])}`] : []);
  return [String(o.compte ?? o.employe ?? o.no ?? ''), ...m('debit', 'débit '), ...m('credit', 'crédit '), ...m('montant', ''), ...m('prix', `${String(o.quantite ?? 1)} x `), ...m('net', 'net ')].join(' ').trim();
}

function rendre(champ: string, v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number' && MONETAIRES.has(champ)) return formater(v);
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x ? resumerLigne(x as Objet) : String(x))).join(' ; ') || null;
  if (typeof v === 'object') return Object.values(v).join(', ');
  return String(v);
}

function champsModifies(avant: Objet | undefined, apres: Objet | undefined): ChampModifie[] {
  return [...new Set([...Object.keys(avant ?? {}), ...Object.keys(apres ?? {})])]
    .filter((c) => JSON.stringify(avant?.[c]) !== JSON.stringify(apres?.[c]))
    .map((champ) => ({ champ, avant: rendre(champ, avant?.[champ]), apres: rendre(champ, apres?.[champ]) }))
    .filter((c) => c.avant !== c.apres);
}

/**
 * Compare l'état avant et après une action. La piste d'audit est déduite des données elles-mêmes :
 * une nouvelle fonction ne peut pas oublier de s'y inscrire.
 */
export function comparerInstantanes(avant: Instantane, apres: Instantane): Changement[] {
  return SUIVIS.flatMap(({ objet, cle, liste }) => {
    const [a, b] = [avant, apres].map((v) => new Map(liste(v).map((x) => [String(x[cle]), x]))) as [Map<string, Objet>, Map<string, Objet>];
    return [...new Set([...a.keys(), ...b.keys()])].flatMap((k): Changement[] => {
      const [x, y] = [a.get(k), b.get(k)];
      if (x && y && JSON.stringify(x) === JSON.stringify(y)) return [];
      const champs = champsModifies(x, y);
      return champs.length ? [{ objet, cle: k, genre: !x ? 'création' : !y ? 'destruction' : 'modification', champs }] : [];
    });
  });
}

export function inscrire(d: DonneesCompagnie, e: { quand: number; utilisateur: string; pgm: string; action: string; changements: Changement[] }): void {
  if (e.changements.length === 0) return;
  d.audit.unshift({ no: d.prochainNo.audit++, ...e, nature: natureDe(e.action, e.changements) });
  d.audit.length = Math.min(d.audit.length, CONSERVES);
}
