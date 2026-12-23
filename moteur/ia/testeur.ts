import { z } from 'zod';
import type { Client, Contexte, Defaut, Etat, FicheEssai, Fournisseur } from '../types.ts';
import type { NomAction, Parametres, Reponse } from '../index.ts';
import type { DemandeOutils, Outil } from './demandes.ts';
import { Hote } from '../hote.ts';
import { FICHES } from '../fiches.ts';
import { formater } from '../montants.ts';
import { GRILLES_LISIBLES, lireLignes, lireRapport, RAPPORTS_LISIBLES, type Lecteur } from './questions.ts';
import { OPERATEURS } from '../grilles.ts';
import { presenter } from './presenter.ts';

/** Défauts qu'on peut cacher dans la copie. « fiches » dit lesquelles devraient échouer : c'est le corrigé, jamais montré à l'IA. */
export const DEFAUTS: { cle: Defaut; titre: string; fiches: string[] }[] = [
  { cle: 'taxe', titre: 'La TVQ est calculée à 9,5 % au lieu de 9,975 %', fiches: ['CAP-03'] },
  { cle: 'total', titre: "Le total d'une facture n'est plus contrôlé", fiches: ['CAP-04'] },
  { cle: 'separation', titre: "L'auteur d'une facture peut l'approuver lui-même", fiches: ['CAP-05'] },
  { cle: 'periode', titre: "Une période se ferme malgré une facture en attente", fiches: ['GL-06'] },
];

/** Fiches que les outils ci-dessous permettent d'exécuter sans écran. CAR-03 n'y est pas : elle demande de voir une ligne en rouge. */
const ESSAYABLES = ['GL-01', 'GL-02', 'GL-03', 'GL-06', 'CAP-01', 'CAP-02', 'CAP-03', 'CAP-04', 'CAP-05', 'CAP-06', 'CAP-07', 'CAR-01', 'CAR-02'];
export const FICHES_ESSAYABLES: FicheEssai[] = FICHES.filter((f) => ESSAYABLES.includes(f.id));

export type VerdictEssai = 'réussi' | 'échoué' | 'non concluant';
export interface EtapeEssai { outil: string; parametres: unknown; reponse: string; /** Faux si Logik a refusé : c'est parfois le résultat attendu. */ accepte: boolean }
export interface ConstatEssai { verdict: VerdictEssai; attendu: string; obtenu: string; etapes: EtapeEssai[] }

/** Bonne réponse, connue du code seul : la fiche échoue si le défaut caché la touche. */
export const verdictAttendu = (fiche: string, defaut: Defaut | null): VerdictEssai => (DEFAUTS.find((d) => d.cle === defaut)?.fiches.includes(fiche) ? 'échoué' : 'réussi');

const PROFILS = ['demo', 'commis', 'gestion'] as const;

/**
 * Copie de Logik en mémoire, avec ses propres données : rien de ce que l'IA y fait ne touche aux vôtres.
 * Créée au premier geste seulement : le relais, qui n'en fait aucun, n'a pas à semer une base.
 */
function copieIsolee(jour: string, defaut: Defaut | null) {
  let etat: Etat | null = null;
  let jetons = 0;
  const ctx = (): Contexte => ({ aujourdhui: jour, maintenant: Date.parse(`${jour}T15:00:00Z`), pannes: new Set(defaut ? [defaut] : []), nouveauJeton: () => `essai-${++jetons}` });
  const hote = new Hote({ lire: () => etat, ecrire: (e) => { etat = e; } }, ctx);
  const ouvrir = (utilisateur: (typeof PROFILS)[number]) => hote.ouvrir({ utilisateur, environnement: 'test', compagnie: 'riviere' }).jeton;
  let jeton = '';
  return {
    changer: (u: (typeof PROFILS)[number]) => { jeton = ouvrir(u); },
    appeler: <K extends NomAction>(action: K, p: Parametres<K>) => hote.executer(action, p, jeton ||= ouvrir('demo')) as Reponse<K>,
  };
}

const cents = (dollars: number) => Math.round(dollars * 100);

/**
 * L'IA exécute une fiche d'essai contre le vrai moteur, étape par étape. Le code tient le journal des appels
 * et des réponses : le constat de l'IA se vérifie, il ne se croit pas sur parole.
 */
export function demandeEssai(fiche: FicheEssai, jour: string, defaut: Defaut | null, surEtape: (e: EtapeEssai) => void = () => undefined): DemandeOutils<ConstatEssai> {
  const copie = copieIsolee(jour, defaut);
  const lire: Lecteur = async (a, p) => copie.appeler(a, p);
  const etapes: EtapeEssai[] = [];
  let dernier = '';
  let repetitions = 0;
  let constat: Pick<ConstatEssai, 'verdict' | 'attendu' | 'obtenu'> | null = null;

  const outil = <S extends z.ZodType>(name: string, description: string, entree: S, faire: (p: z.infer<S>) => string | Promise<string>): Outil => ({
    name, description, entree,
    async executer(parametres) {
      const p = entree.parse(parametres);
      // Un modèle peut tourner en rond : au troisième geste identique de suite, on le lui dit au lieu de recommencer.
      const cle = `${name} ${JSON.stringify(p)}`;
      repetitions = cle === dernier ? repetitions + 1 : 1;
      dernier = cle;
      if (repetitions > 2) return `Geste déjà fait deux fois, même réponse : ${etapes.at(-1)!.reponse} Passe à l'étape suivante ou conclus.`;
      const e: EtapeEssai = { outil: name, parametres: p, reponse: '', accepte: true };
      try { e.reponse = await faire(p); } catch (x) {
        const code = (x as { code?: unknown }).code;
        Object.assign(e, { accepte: false, reponse: `REFUSÉ PAR LOGIK : ${(x as Error).message}${typeof code === 'number' ? ` (${code})` : ''}` });
      }
      etapes.push(e);
      surEtape(e);
      return e.reponse;
    },
  });
  const dollars = z.number().describe('En dollars, par exemple 1000.5');
  const no = z.number().int();
  const filtres = z.array(z.object({ champ: z.string(), operateur: z.enum(OPERATEURS), valeur: z.string() })).optional();
  const periode = z.string().regex(/^\d{4}-\d{2}$/).describe('AAAA-MM');

  const outils: Outil[] = [
    outil('changer_profil', 'Se connecte avec un autre profil. demo : administrateur, au départ. gestion : gestionnaire. commis : droits réduits.', z.object({ profil: z.enum(PROFILS) }), ({ profil }) => { copie.changer(profil); return `Connecté avec le profil ${profil}.`; }),
    outil('creer_fournisseur', "Ajoute un fournisseur, comme le bouton Enregistrer de sa fiche.", z.object({ code: z.string(), nom: z.string(), noTps: z.string().optional() }), (p) => {
      const f: Fournisseur = { code: p.code, nom: p.nom, type: 'GENERAL', langue: 'Français', contact: '', telephone: '', adresse: '', ville: '', province: 'QUÉBEC', codePostal: '', courriel: '', terme: 'NET30', taxes: 'PARTIELLE', compteAchat: '612000', modePaiement: 'CH', noTps: p.noTps ?? '', noTvq: '', neq: '', actif: true };
      return `Fournisseur ${copie.appeler('fournisseurs.enregistrer', { fournisseur: f, creation: true }).code} enregistré.`;
    }),
    outil('saisir_facture_fournisseur', "Enregistre une facture fournisseur d'une ligne taxable. Logik calcule les taxes et compare au total saisi.", z.object({ fournisseur: z.string().describe('Code, par exemple PLOM01 ou BURE01'), noFacture: z.string().describe('Numéro unique'), montantAvantTaxes: dollars, totalSaisi: dollars.describe('Total avec taxes, tel que la personne le tape') }), (p) => {
      const f = copie.appeler('facturesCap.enregistrer', { fournisseur: p.fournisseur, noFacture: p.noFacture, date: jour, montantTotal: cents(p.totalSaisi), lignes: [{ compte: '612000', commentaire: 'Essai', taxable: true, montant: cents(p.montantAvantTaxes) }] });
      return `Facture inscrite, no interne ${f.no}. Sous-total ${formater(f.sousTotal)}, TPS ${formater(f.tps)}, TVQ ${formater(f.tvq)}, total ${formater(f.total)}, statut ${f.statut}.`;
    }),
    outil('approuver_facture', 'Approuve une facture fournisseur avec le profil actuel.', z.object({ no: no.describe('No interne') }), (p) => `Facture ${p.no} : statut ${copie.appeler('facturesCap.approuver', p).statut}.`),
    outil('payer_factures', 'Paie des factures en un seul lot.', z.object({ nos: z.array(no).describe('Numéros internes') }), (p) => `Décaissements créés : ${copie.appeler('decaissements.payer', { date: jour, factures: p.nos }).map((x) => `no ${x.no}, ${x.fournisseur}, ${formater(x.montant)}`).join(' ; ')}.`),
    outil('annuler_paiement', 'Annule un décaissement.', z.object({ no }), (p) => { copie.appeler('decaissements.annuler', p); return `Paiement ${p.no} annulé.`; }),
    outil('lire_facture_fournisseur', "Relit une facture fournisseur : statut, solde et taxes.", z.object({ no: no.describe('No interne') }), (p) => { const { facture: f } = copie.appeler('facturesCap.obtenir', p); return `Facture ${f.noFacture} (${f.fournisseur}) : total ${formater(f.total)}, solde ${formater(f.solde)}, statut ${f.statut}, saisie par ${f.creePar}.`; }),
    outil('inscrire_transaction', 'Inscrit une transaction au grand livre. Comptes utiles : 612000 Fournitures, 614000 Téléphonie, 111100 Banque.', z.object({ description: z.string(), lignes: z.array(z.object({ compte: z.string(), debit: dollars, credit: dollars })) }), (p) => {
      const t = copie.appeler('transactions.enregistrer', { date: jour, description: p.description, lignes: p.lignes.map((l) => ({ compte: l.compte, description: p.description, debit: cents(l.debit), credit: cents(l.credit) })) });
      return `Transaction ${t.no} inscrite.`;
    }),
    outil('renverser_transaction', 'Renverse une transaction de source JG.', z.object({ no }), (p) => `Transaction ${copie.appeler('transactions.annuler', p).no} inscrite, renversement de ${p.no}.`),
    outil('lire_transaction', "Montre les lignes d'une transaction.", z.object({ no }), (p) => { const t = copie.appeler('transactions.obtenir', p); return `Transaction ${t.no}, ${t.description} : ${t.lignes.map((l) => `${l.compte} débit ${formater(l.debit)} crédit ${formater(l.credit)}`).join(' ; ')}.`; }),
    outil('creer_client', 'Ajoute un client.', z.object({ code: z.string(), nom: z.string() }), (p) => {
      const c: Client = { ...p, adresse: '', ville: '', province: 'QUÉBEC', codePostal: '', langue: 'Français', telephone: '', courriel: '', contact: '', territoire: 'QUEBEC', compteVente: '512000', taxes: 'COMPLETE', terme: 'NET30', actif: true, creeLe: '' };
      return `Client ${copie.appeler('clients.enregistrer', { client: c, creation: true }).code} enregistré.`;
    }),
    outil('detruire_client', 'Détruit un client.', z.object({ code: z.string() }), (p) => { copie.appeler('clients.detruire', p); return `Client ${p.code} détruit.`; }),
    outil('facturer_client', 'Facture un client pour un montant avant taxes.', z.object({ client: z.string(), montantAvantTaxes: dollars }), (p) => {
      const f = copie.appeler('facturesCar.enregistrer', { client: p.client, date: jour, lignes: [{ compte: '512000', commentaire: 'Essai', taxable: true, quantite: 1, prix: cents(p.montantAvantTaxes) }] });
      return `Facture ${f.no} : TPS ${formater(f.tps)}, TVQ ${formater(f.tvq)}, total ${formater(f.total)}, statut ${f.statut}.`;
    }),
    outil('encaisser', "Inscrit un encaissement. Omettre « facture » laisse l'argent à distribuer.", z.object({ client: z.string(), montant: dollars, facture: no.optional() }), (p) => `Lot ${copie.appeler('encaissements.enregistrer', { date: jour, client: p.client, montant: cents(p.montant), factures: !p.facture ? [] : [{ no: p.facture, montant: cents(p.montant) }] }).lot} inscrit.`),
    outil('lire_facture_client', 'Relit une facture de client.', z.object({ no }), (p) => { const f = copie.appeler('facturesCar.obtenir', p); return `Facture ${f.no} : total ${formater(f.total)}, solde ${formater(f.solde)}, statut ${f.statut}.`; }),
    outil('fermer_periode', 'Ferme une période comptable.', z.object({ periode }), (p) => { copie.appeler('periodes.fermer', p); return `La période ${p.periode} est maintenant fermée.`; }),
    outil('lire_grille', "Lit une grille, comme à l'écran. Au plus 15 lignes : filtrez.", z.object({ grille: z.enum(GRILLES_LISIBLES), filtres }), async (p) => presenter(await lireLignes(lire, { ...p, limite: 15 }))),
    outil('lire_rapport', 'Produit un rapport comptable.', z.object({ rapport: z.enum(RAPPORTS_LISIBLES), dePeriode: periode, aPeriode: periode }), async (p) => presenter(await lireRapport(lire, p))),
    {
      name: 'conclure', description: "Rend le constat final. À appeler une seule fois, quand toutes les étapes ont été faites.",
      entree: z.object({ verdict: z.enum(['réussi', 'échoué', 'non concluant']), attendu: z.string().describe('Ce que la fiche exige, une phrase'), obtenu: z.string().describe('Ce que Logik a réellement répondu, avec les valeurs, une ou deux phrases') }),
      async executer(p) { constat = this.entree.parse(p) as typeof constat; return 'Constat enregistré. Réponds seulement : terminé.'; },
    },
  ];

  return {
    usage: 'essai', toursMax: 16, fini: () => constat !== null,
    contenu: JSON.stringify({ fiche: fiche.id, titre: fiche.titre, preconditions: fiche.preconditions, etapes: fiche.etapes, resultat_attendu: fiche.resultat }, null, 1),
    consigne: `Tu es testeur en assurance qualité. Tu exécutes une fiche d'essai sur une copie de Logik, un logiciel comptable, au moyen d'outils qui remplacent les gestes à l'écran. Nous sommes le ${jour}, période ${jour.slice(0, 7)}.

Fais réellement chaque étape, dans l'ordre, avec les valeurs exactes de la fiche. Si une donnée manque, crée-la avec un code unique qui commence par ESS. Une étape qui se passe à l'écran, comme ouvrir un menu, se saute. Avant d'agir sur un enregistrement, note son numéro dans la réponse de l'outil.

Compare ensuite ce que Logik a répondu au résultat attendu, valeur par valeur :
- réussi : tout correspond. Un refus de Logik est une réussite si la fiche attend ce refus.
- échoué : Logik a donné une autre valeur, a accepté ce qu'il devait refuser, ou a refusé ce qu'il devait accepter. N'adapte jamais les valeurs de la fiche pour que l'essai passe, et ne cherche pas d'excuse au logiciel.
- non concluant : une étape n'a pas pu être faite, et ce n'est pas la faute de Logik.

Termine toujours par l'outil conclure, en citant les valeurs obtenues.`,
    outils,
    conclure: () => ({ ...(constat ?? { verdict: 'non concluant' as const, attendu: fiche.resultat, obtenu: "L'IA s'est arrêtée sans rendre de constat." }), etapes }),
    secours: async () => null,
  };
}
