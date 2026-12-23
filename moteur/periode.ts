import type { DonneesCompagnie } from './types.ts';
import { erreur } from './erreurs.ts';
import { formater } from './montants.ts';
import { compter } from './texte.ts';
import { CONTROLE } from './ecritures.ts';

const somme = <T>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

/** Argent reçu mais pas encore appliqué à une facture, par client. */
export function nonDistribues(d: DonneesCompagnie): Map<string, number> {
  const parClient = new Map<string, number>();
  for (const e of d.encaissements) {
    const reste = e.annule ? 0 : e.montant - somme(e.factures, (f) => f.montant);
    if (reste) parClient.set(e.client, (parClient.get(e.client) ?? 0) + reste);
  }
  return parClient;
}

export interface Concordance { compte: string; nom: string; grandLivre: number; auxiliaire: number; ecart: number }

/** Compare chaque compte de contrôle à la somme de son auxiliaire. Un écart révèle toujours une erreur. */
export function verifierAuxiliaires(d: DonneesCompagnie): Concordance[] {
  const solde = (compte: string) => somme(d.transactions.flatMap((t) => t.lignes).filter((l) => l.compte === compte), (l) => l.debit - l.credit);
  const ligne = (compte: string, nom: string, grandLivre: number, auxiliaire: number) => ({ compte, nom, grandLivre, auxiliaire, ecart: grandLivre - auxiliaire });
  return [
    ligne(CONTROLE.aPayer, 'Comptes à payer', -solde(CONTROLE.aPayer), somme(d.facturesCap, (f) => f.solde)),
    ligne(CONTROLE.aRecevoir, 'Comptes à recevoir', solde(CONTROLE.aRecevoir), somme(d.facturesCar, (f) => f.solde) - somme([...nonDistribues(d).values()], (v) => v)),
  ];
}

export interface ControlePeriode {
  titre: string;
  ok: boolean;
  /** Un contrôle bloquant empêche la fermeture ; les autres demandent seulement une attention. */
  bloquant: boolean;
  detail: string;
  /** Où aller pour régler le problème. */
  lien?: string;
}

export function controlerPeriode(d: DonneesCompagnie, periode: string, jour: string): ControlePeriode[] {
  if (!d.periodes.some((p) => `${p.annee}-${String(p.mois).padStart(2, '0')}` === periode)) throw erreur('INTROUVABLE');
  const termine = jour.slice(0, 7) > periode;
  const dedans = <T extends { periode: string }>(l: T[]) => l.filter((x) => x.periode === periode);
  const ecarts = verifierAuxiliaires(d).filter((c) => c.ecart !== 0);
  const fausses = dedans(d.transactions).filter((t) => somme(t.lignes, (l) => l.debit - l.credit) !== 0);
  const aApprouver = dedans(d.facturesCap).filter((f) => f.statut === 'À approuver');
  const enAttente = dedans(d.encaissements).filter((e) => !e.annule && somme(e.factures, (f) => f.montant) !== e.montant);
  const anterieures = d.periodes.filter((p) => p.ouverte && `${p.annee}-${String(p.mois).padStart(2, '0')}` < periode);
  const paies = dedans(d.paies).filter((p) => !p.annulee);
  return [
    { titre: 'Transactions balancées', bloquant: true, ok: fausses.length === 0, detail: fausses.length ? `Transactions en déséquilibre : ${fausses.map((t) => t.no).join(', ')}` : compter(dedans(d.transactions).length, 'transaction vérifiée') },
    { titre: 'Auxiliaires concordants', bloquant: true, ok: ecarts.length === 0, lien: '/rapport/auxiliaires', detail: ecarts.length ? ecarts.map((c) => `${c.nom} : écart de ${formater(c.ecart)}`).join(' ; ') : 'Comptes à payer et à recevoir égalent le grand livre' },
    { titre: 'Factures approuvées', bloquant: true, ok: aApprouver.length === 0, lien: '/page/approbations', detail: aApprouver.length ? `${compter(aApprouver.length, 'facture')} en attente, pour ${formater(somme(aApprouver, (f) => f.total))}` : 'Aucune facture en attente' },
    { titre: 'Période terminée', bloquant: false, ok: termine, detail: termine ? 'Le mois est écoulé' : "Le mois n'est pas fini : plus rien ne pourra y être inscrit après la fermeture" },
    { titre: 'Banque conciliée', bloquant: false, ok: d.releves.some((r) => r.periode === periode && r.concilie), lien: '/page/conciliation', detail: d.releves.some((r) => r.periode === periode && r.concilie) ? 'Le relevé du mois est concilié' : 'Aucun relevé concilié pour ce mois' },
    { titre: 'Encaissements distribués', bloquant: false, ok: enAttente.length === 0, lien: '/grille/encaissements', detail: enAttente.length ? `Lots à distribuer : ${enAttente.map((e) => e.lot).join(', ')}` : 'Tout est appliqué à des factures' },
    { titre: 'Paie inscrite', bloquant: false, ok: paies.length > 0, lien: '/grille/paies', detail: paies.length ? `${compter(paies.length, 'paie')} dans la période` : 'Aucune paie dans la période' },
    { titre: 'Périodes antérieures fermées', bloquant: false, ok: anterieures.length === 0, lien: '/grille/periodes', detail: anterieures.length ? `Encore ouvertes : ${anterieures.map((p) => `${p.annee}-${p.mois}`).join(', ')}` : 'Aucune période antérieure ouverte' },
  ];
}

/** Même contrôle, que la fermeture vienne de l'assistant ou de la fiche de la période. */
export function exigerFermable(d: DonneesCompagnie, periode: string): void {
  const bloquants = controlerPeriode(d, periode, '').filter((c) => c.bloquant && !c.ok);
  if (bloquants.length) throw erreur('PERIODE_CONTROLES', periode, bloquants.map((c) => `${c.titre} : ${c.detail}`).join('. '));
}
