import type { Contexte, DonneesCompagnie, Environnement, Etat, Role, Session, Utilisateur } from './types.ts';
import { erreur, ErreurMetier } from './erreurs.ts';
import type { Portee } from './ecritures.ts';
import * as gl from './gl.ts';
import * as cap from './cap.ts';
import * as car from './car.ts';
import * as paie from './paie.ts';
import { controlerPeriode } from './periode.ts';
import * as banque from './conciliation.ts';
import { COMMUNS, comparerInstantanes, inscrire } from './audit.ts';
import * as campagne from './campagne.ts';
import { tableauDeBord } from './tableau.ts';
import type { StatutEssai } from './types.ts';
import { GRILLES, lireGrille, type DemandeGrille } from './grilles.ts';
import { produireRapport, type Criteres } from './rapports.ts';
import { comparer, type RapportComparable } from './comparaison.ts';
import { COMPAGNIES, semer } from './semis.ts';
import { elementsDe, MODULES } from './menus.ts';
import { entreeConciliation } from './ia/banque.ts';
import { entreeFacture, verifierSaisie, type PropositionFacture } from './ia/saisie.ts';

export const VERSION = '1.2.0';
const DUREE_SESSION = 12 * 60 * 60 * 1000;
const DUREE_SESSION_EN_PANNE = 1_500;

interface Requete extends Portee { etat: Etat; utilisateur: Utilisateur }
type Action = (r: Requete, p: never) => unknown;
interface Definition<A extends Action> { pgm?: string; mutation: boolean; faire: A }

const lire = <A extends Action>(faire: A, pgm?: string): Definition<A> => ({ faire, mutation: false, ...(pgm ? { pgm } : {}) });
const muter = <A extends Action>(faire: A, pgm?: string): Definition<A> => ({ faire, mutation: true, ...(pgm ? { pgm } : {}) });

const trouver = <T>(x: T | undefined): T => {
  if (x === undefined) throw erreur('INTROUVABLE');
  return x;
};

/** Toutes les actions offertes à l'interface, avec l'écran qui en contrôle l'accès. */
const ACTIONS = {
  'session.contexte': lire(({ etat, session, utilisateur, d, ctx }: Requete, _p: Record<string, never>) => ({
    utilisateur: { code: utilisateur.code, nom: utilisateur.nom, role: utilisateur.role },
    environnement: session.environnement,
    compagnie: { cle: session.compagnie, nom: d.nom },
    compagnies: COMPAGNIES.map(({ cle, nom }) => ({ cle, nom })),
    aujourdhui: ctx.aujourdhui,
    semeLe: etat.semeLe,
    version: VERSION,
    restrictions: restrictionsDe(utilisateur, ctx),
    libelleRenomme: ctx.pannes.has('libelle'),
  })),
  'session.changerCompagnie': muter(({ session }: Requete, p: { compagnie: string }) => {
    trouver(COMPAGNIES.find((x) => x.cle === p.compagnie));
    session.compagnie = p.compagnie;
    return p;
  }),
  'session.fermer': muter(({ etat, session }: Requete, _p: Record<string, never>) => {
    etat.sessions = etat.sessions.filter((s) => s.jeton !== session.jeton);
    return {};
  }),

  'tableau.lire': lire(({ d, ctx, utilisateur }: Requete, _p: Record<string, never>) => {
    const refuses = restrictionsDe(utilisateur, ctx);
    return tableauDeBord(d, ctx.aujourdhui, (pgm) => refuses.includes(pgm));
  }),
  'grille.lire': lire(({ d, etat, ctx, utilisateur }: Requete, p: DemandeGrille) => {
    const pgm = GRILLES[p.grille]?.pgm;
    if (pgm) exigerAcces(utilisateur, ctx, pgm);
    return lireGrille({ ...d, audit: auditVisible(d, utilisateur, ctx) }, etat, ctx.aujourdhui, p);
  }),
  'listes.lire': lire(({ d }: Requete, _p: Record<string, never>) => ({
    comptes: d.comptes.map(({ code, nom, categorie, actif }) => ({ code, nom, categorie, actif })),
    fournisseurs: d.fournisseurs.map(({ code, nom, actif, terme, taxes, compteAchat }) => ({ code, nom, actif, terme, taxes, compteAchat })),
    clients: d.clients.map(({ code, nom, actif, terme, taxes, compteVente }) => ({ code, nom, actif, terme, taxes, compteVente })),
    termes: d.termes,
    groupes: [...new Set(d.comptes.map((x) => x.groupe))],
    periodes: d.periodes,
  })),

  'comptes.obtenir': lire(({ d }: Requete, p: { code: string }) => trouver(d.comptes.find((x) => x.code === p.code)), '10.10.101'),
  'comptes.enregistrer': muter(gl.enregistrerCompte, '10.10.101'),
  'comptes.detruire': muter(gl.detruireCompte, '10.10.101'),
  'periodes.definir': muter(gl.definirPeriode, '10.10.103'),
  'periodes.controler': lire(({ d, ctx }: Requete, p: { periode: string }) => controlerPeriode(d, p.periode, ctx.aujourdhui), '10.20.220'),
  'periodes.fermer': muter((r: Requete, p: { periode: string }) => {
    trouver(/^\d{4}-\d{2}$/.test(p.periode) || undefined);
    const [annee, mois] = p.periode.split('-').map(Number) as [number, number];
    return gl.definirPeriode(r, { annee, mois, ouverte: false });
  }, '10.20.220'),
  'conciliation.lire': lire(({ d, ctx }: Requete, _p: Record<string, never>) => {
    const r = banque.releveOuvert(d) ?? null;
    const prochaine = banque.prochainePeriode(d, ctx.aujourdhui);
    return {
      releve: r, etat: r ? banque.etatConciliation(d, r) : null, groupes: r ? banque.trouverGroupes(d, r) : [], pourIA: r ? entreeConciliation(d, r) : null,
      comptes: d.comptes.filter(banque.estCompteAjustement).map(({ code, nom }) => ({ code, nom })),
      concilies: d.releves.filter((x) => x.concilie).map(({ periode, soldeFin, concilie, lignes }) => ({ periode, soldeFin, concilie: concilie!, lignes: lignes.length })),
      prochaine, exemple: !r && prochaine ? banque.releveExemple(d, prochaine) : null,
    };
  }, '10.20.210'),
  'conciliation.importer': muter(banque.importerReleve, '10.20.210'),
  'conciliation.regler': muter(banque.reglerLigne, '10.20.210'),
  'conciliation.detacher': muter(banque.detacherLigne, '10.20.210'),
  'conciliation.conclure': muter((r: Requete, _p: Record<string, never>) => banque.conclureReleve(r), '10.20.210'),
  'budgets.enregistrer': muter(gl.enregistrerBudget, '10.10.110'),
  'transactions.obtenir': lire(({ d }: Requete, p: { no: number }) => trouver(d.transactions.find((x) => x.no === p.no)), '10.20.201'),
  'transactions.enregistrer': muter(gl.enregistrerTransaction, '10.20.201'),
  'transactions.annuler': muter(gl.renverserTransaction, '10.20.201'),

  'fournisseurs.obtenir': lire(({ d }: Requete, p: { code: string }) => trouver(d.fournisseurs.find((x) => x.code === p.code)), '30.10.101'),
  'fournisseurs.enregistrer': muter(cap.enregistrerFournisseur, '30.10.101'),
  'fournisseurs.detruire': muter(cap.detruireFournisseur, '30.10.101'),
  'facturesCap.obtenir': lire(({ d }: Requete, p: { no: number }) => {
    const facture = trouver(d.facturesCap.find((x) => x.no === p.no));
    return { facture, ecriture: trouver(d.transactions.find((t) => t.no === facture.transaction)) };
  }, '30.20.201'),
  'facturesCap.aPayer': lire(({ d }: Requete, _p: Record<string, never>) => d.facturesCap.filter((f) => f.statut === 'À payer')
    .map((f) => ({ ...f, nom: d.fournisseurs.find((x) => x.code === f.fournisseur)!.nom })).sort((a, b) => a.dateDue.localeCompare(b.dateDue)), '30.20.203'),
  'facturesCap.aApprouver': lire(({ d }: Requete, _p: Record<string, never>) => d.facturesCap.filter((f) => f.statut === 'À approuver')
    .map((f) => ({ ...f, nom: d.fournisseurs.find((x) => x.code === f.fournisseur)!.nom })), '30.20.202'),
  'facturesCap.approuver': muter(cap.approuverFacture, '30.20.202'),
  'facturesCap.refuser': muter(cap.refuserFacture, '30.20.202'),
  'facturesCap.enregistrer': muter(cap.enregistrerFacture, '30.20.201'),
  'facturesCap.annuler': muter(cap.annulerFacture, '30.20.201'),
  'decaissements.obtenir': lire(({ d }: Requete, p: { no: number }) => trouver(d.decaissements.find((x) => x.no === p.no)), '30.20.205'),
  'decaissements.payer': muter(cap.payerEnLot, '30.20.203'),
  'decaissements.annuler': muter(cap.annulerDecaissement, '30.20.205'),

  'clients.obtenir': lire(({ d }: Requete, p: { code: string }) => trouver(d.clients.find((x) => x.code === p.code)), '20.10.101'),
  'clients.enregistrer': muter(car.enregistrerClient, '20.10.101'),
  'clients.detruire': muter(car.detruireClient, '20.10.101'),
  'facturesCar.obtenir': lire(({ d }: Requete, p: { no: number }) => trouver(d.facturesCar.find((x) => x.no === p.no)), '20.20.201'),
  'facturesCar.ouvertes': lire(({ d }: Requete, p: { client: string }) => d.facturesCar.filter((f) => f.client === p.client && f.statut === 'Ouverte'), '20.20.202'),
  'facturesCar.enregistrer': muter(car.enregistrerFactureCar, '20.20.201'),
  'facturesCar.annuler': muter(car.annulerFactureCar, '20.20.201'),
  'encaissements.obtenir': lire(({ d }: Requete, p: { lot: number }) => trouver(d.encaissements.find((x) => x.lot === p.lot)), '20.20.202'),
  'encaissements.enregistrer': muter(car.encaisser, '20.20.202'),
  'encaissements.annuler': muter(car.annulerEncaissement, '20.20.202'),

  'employes.obtenir': lire(({ d }: Requete, p: { code: string }) => trouver(d.employes.find((x) => x.code === p.code)), '50.10.101'),
  'employes.enregistrer': muter(paie.enregistrerEmploye, '50.10.101'),
  'employes.detruire': muter(paie.detruireEmploye, '50.10.101'),
  'paies.preparer': lire(({ d }: Requete, _p: Record<string, never>) => ({ employes: d.employes.filter((e) => e.actif), dejaPayees: d.paies.filter((x) => !x.annulee).map((x) => x.date) }), '50.20.201'),
  'paies.calculer': lire(({ d }: Requete, p: { heures: paie.HeuresSaisies[] }) => paie.calculerPaie(d, p.heures), '50.20.201'),
  'paies.enregistrer': muter(paie.enregistrerPaie, '50.20.201'),
  'paies.obtenir': lire(({ d }: Requete, p: { no: number }) => trouver(d.paies.find((x) => x.no === p.no)), '50.20.202'),
  'paies.annuler': muter(paie.annulerPaie, '50.20.202'),
  'audit.obtenir': lire(({ d, utilisateur, ctx }: Requete, p: { no: number }) => trouver(auditVisible(d, utilisateur, ctx).find((x) => x.no === p.no)), '80.30.370'),

  'campagne.lire': lire(({ etat }: Requete, _p: Record<string, never>) => ({
    campagnes: etat.campagnes.map((c) => ({ ...c, statistiques: campagne.statistiques(c), avis: campagne.avis(c), fiches: campagne.fichesDe(c) })),
    testeurs: etat.utilisateurs.map(({ code, nom }) => ({ code, nom })),
  }), '90.20.203'),
  'campagne.noter': muter(({ etat, session, ctx }: Requete, p: { fiche: string; statut: StatutEssai | 'à faire'; note: string }) => campagne.noter(etat, session.utilisateur, ctx.aujourdhui, p), '90.20.203'),
  'campagne.attribuer': muter(({ etat }: Requete, p: { fiche: string; utilisateur: string }) => campagne.attribuer(etat, p), '90.20.203'),
  'campagne.importer': muter(({ etat, utilisateur }: Requete, p: { rapport: campagne.RapportVersable }) => {
    exigerRole(utilisateur, 'admin');
    return campagne.importer(etat, p.rapport);
  }, '90.20.203'),
  'campagne.ajouterFiche': muter(({ etat }: Requete, p: Parameters<typeof campagne.ajouterFiche>[1]) => campagne.ajouterFiche(etat, p), '90.20.203'),
  'campagne.cloturer': muter(({ etat, ctx, utilisateur }: Requete, p: { version: string }) => {
    exigerRole(utilisateur, 'admin', 'gestionnaire');
    return campagne.cloturer(etat, ctx.aujourdhui, p);
  }, '90.20.203'),

  'utilisateurs.obtenir': lire(({ etat }: Requete, p: { code: string }) => trouver(etat.utilisateurs.find((x) => x.code === p.code)), '80.10.162'),
  'utilisateurs.enregistrer': muter(({ etat, utilisateur }: Requete, p: { code: string; actif: boolean; restrictions: string[] }) => {
    if (p.code === utilisateur.code) throw erreur('SOI_MEME');
    const cible = trouver(etat.utilisateurs.find((x) => x.code === p.code));
    const connus = new Set(MODULES.flatMap(elementsDe).map((e) => e.pgm));
    cible.actif = p.actif;
    cible.restrictions = p.restrictions.filter((x) => connus.has(x));
    if (!p.actif) etat.sessions = etat.sessions.filter((s) => s.utilisateur !== p.code);
    return cible;
  }, '80.10.162'),

  'rapports.produire': lire(({ d, ctx, utilisateur }: Requete, p: { rapport: string; criteres: Criteres }) => {
    const element = MODULES.flatMap(elementsDe).find((e) => e.ecran?.type === 'rapport' && e.ecran.cle === p.rapport);
    exigerAcces(utilisateur, ctx, trouver(element).pgm);
    return produireRapport(d, p.rapport, p.criteres, ctx.aujourdhui);
  }),
  'comparaison.executer': lire(({ etat, session }: Requete, p: { rapport: RapportComparable; criteres: Criteres }) =>
    comparer(etat.environnements.acceptation[session.compagnie]!, etat.environnements.test[session.compagnie]!, p.rapport, p.criteres), '90.10.102'),
  'ia.entreeFacture': lire(({ d, ctx }: Requete, p: { texte: string }) => entreeFacture(d, p.texte, ctx.aujourdhui), '90.10.101'),
  'ia.verifierSaisie': lire((r: Requete, p: { texte: string; proposition: PropositionFacture }) => verifierSaisie(r, p.texte, p.proposition), '90.10.101'),
  'donnees.reinitialiser': muter(({ etat, ctx, session }: Requete, _p: Record<string, never>) => {
    const neuf = semer(ctx);
    neuf.sessions = [session];
    Object.assign(etat, neuf);
    return { semeLe: etat.semeLe };
  }, '80.50.501'),
} as const;

export type NomAction = keyof typeof ACTIONS;
type Faire<K extends NomAction> = (typeof ACTIONS)[K]['faire'];
export type Parametres<K extends NomAction> = Parameters<Faire<K>>[1];
export type Reponse<K extends NomAction> = ReturnType<Faire<K>>;

export function restrictionsDe(u: Utilisateur, ctx: Contexte): string[] {
  return ctx.pannes.has('droits') ? [...u.restrictions, '30.20.201', '30.10.101'] : u.restrictions;
}

function exigerAcces(u: Utilisateur, ctx: Contexte, pgm: string): void {
  if (restrictionsDe(u, ctx).includes(pgm)) throw erreur('DROITS', pgm);
}

function exigerRole(u: Utilisateur, ...roles: Role[]): void {
  if (!roles.includes(u.role)) throw erreur('DROITS', `réservé au profil ${roles.join(' ou ')}`);
}

/** L'audit ne contourne pas les droits : on n'y lit pas ce qui vient d'un écran refusé. */
function auditVisible(d: DonneesCompagnie, u: Utilisateur, ctx: Contexte) {
  const refuses = restrictionsDe(u, ctx);
  return d.audit.filter((e) => !refuses.includes(e.pgm));
}

export function ouvrirSession(etat: Etat, ctx: Contexte, p: { utilisateur: string; environnement: Environnement; compagnie: string }): Session {
  if (ctx.pannes.has('indisponible')) throw erreur('INDISPONIBLE');
  const u = etat.utilisateurs.find((x) => x.code === p.utilisateur && x.actif);
  if (!u || !etat.environnements[p.environnement]?.[p.compagnie]) throw erreur('INTROUVABLE');
  const session: Session = { jeton: ctx.nouveauJeton(), ...p, creeLe: ctx.maintenant };
  etat.sessions = [...etat.sessions.filter((s) => ctx.maintenant - s.creeLe < DUREE_SESSION).slice(-50), session];
  return session;
}

/** Point d'entrée unique du moteur, identique dans le navigateur et sur le serveur. */
export function executer(etat: Etat, ctx: Contexte, action: string, parametres: unknown, jeton: string | null, affichee: string | null = null): { resultat: unknown; mutation: boolean } {
  if (ctx.pannes.has('indisponible')) throw erreur('INDISPONIBLE');
  if (!Object.hasOwn(ACTIONS, action)) throw erreur('INTROUVABLE');
  const definition = ACTIONS[action as NomAction] as Definition<Action>;
  const session = etat.sessions.find((s) => s.jeton === jeton);
  const duree = ctx.pannes.has('session') ? DUREE_SESSION_EN_PANNE : DUREE_SESSION;
  const utilisateur = etat.utilisateurs.find((u) => u.code === session?.utilisateur && u.actif);
  if (!session || !utilisateur || ctx.maintenant - session.creeLe > duree) throw erreur('SESSION');
  // La fenêtre annonce ce qu'elle affiche : on n'écrit jamais ailleurs que là où l'utilisateur croit être.
  if (affichee && affichee !== `${session.environnement}/${session.compagnie}`) throw erreur('AUTRE_FENETRE');
  if (definition.pgm) exigerAcces(utilisateur, ctx, definition.pgm);
  const d = etat.environnements[session.environnement][session.compagnie]!;
  const auditable = definition.mutation && definition.pgm !== undefined && action !== 'donnees.reinitialiser';
  const avant = auditable ? structuredClone({ d: { ...d, audit: [] }, utilisateurs: etat.utilisateurs, campagnes: etat.campagnes }) : null;
  const resultat = definition.faire({ etat, d, ctx, session, utilisateur }, (parametres ?? {}) as never);
  if (avant) {
    const changements = comparerInstantanes(avant, { d, utilisateurs: etat.utilisateurs, campagnes: etat.campagnes });
    const communs = changements.filter((c) => COMMUNS.includes(c.objet));
    for (const compagnie of Object.values(etat.environnements).flatMap((e) => Object.values(e))) {
      inscrire(compagnie, { quand: ctx.maintenant, utilisateur: session.utilisateur, pgm: definition.pgm!, action, changements: compagnie === d ? changements : communs });
    }
  }
  return { resultat, mutation: definition.mutation };
}

export { ErreurMetier, semer };
