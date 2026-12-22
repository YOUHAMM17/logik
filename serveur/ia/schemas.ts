import { z } from 'zod';
import type { AnalyseBillet, BilanCampagne, ExplicationEcart, TestGenere, Triage } from '../../moteur/ia/contrats.ts';
import type { PropositionFacture } from '../../moteur/ia/saisie.ts';
import { elementsDe, MODULES } from '../../moteur/menus.ts';

/** Liste fermée : le modèle ne peut pas désigner un écran qui n'existe pas. */
const ECRANS = MODULES.flatMap(elementsDe).filter((e) => e.ecran).map((e) => e.pgm);

/** Schémas imposés au modèle. « satisfies » garantit qu'ils suivent les contrats du moteur. */
export const schemaFacture = z.object({
  fournisseurCode: z.string().nullable().describe('Code exact du fournisseur dans la liste fournie, ou null si aucun ne correspond'),
  fournisseurLu: z.string().describe('Nom du fournisseur tel qu\'imprimé'),
  noFacture: z.string(),
  date: z.string().describe('AAAA-MM-JJ'),
  dateDue: z.string().nullable().describe('AAAA-MM-JJ, ou null si absente'),
  lignes: z.array(z.object({
    compte: z.string().describe('Code du plan comptable fourni'),
    commentaire: z.string(),
    taxable: z.boolean().describe('Vrai si la TPS et la TVQ s\'appliquent à cette ligne'),
    montant: z.number().describe('Montant avant taxes, en dollars'),
  })).describe('Articles et services seulement. La TPS, la TVQ, les sous-totaux et le total ne sont jamais des lignes'),
  tps: z.number(),
  tvq: z.number(),
  total: z.number().describe('Total imprimé, même s\'il semble erroné'),
  remarques: z.array(z.string()).describe('Doutes et anomalies à signaler, en français, une phrase chacun. Vide si rien à signaler'),
}) satisfies z.ZodType<PropositionFacture>;

export const schemaEcarts = z.object({
  resume: z.string().describe('Deux phrases au plus'),
  causes: z.array(z.object({
    transaction: z.number().int().nullable().describe('Numéro de transaction cité dans les faits'),
    compte: z.string(),
    explication: z.string(),
    verification: z.string().describe('Ce qu\'il faut vérifier pour confirmer'),
  })),
  prochaineEtape: z.string(),
}) satisfies z.ZodType<ExplicationEcart>;

export const schemaTriage = z.object({
  synthese: z.string().describe('Deux phrases au plus : combien de causes distinctes, et y a-t-il une vraie régression'),
  verdicts: z.array(z.object({
    test: z.string().describe('Titre du test, copié tel quel'),
    categorie: z.enum(['SESSION', 'DROITS', 'ENVIRONNEMENT', 'TEST_A_ADAPTER', 'REGRESSION', 'INDETERMINE']),
    justification: z.string().describe('Une ou deux phrases qui citent la preuve décisive'),
    action: z.string().describe('Une action concrète'),
  })),
}) satisfies z.ZodType<Triage>;

export const schemaTest = z.object({
  code: z.string().describe('Fichier TypeScript complet'),
  hypotheses: z.array(z.string()),
  couverture: z.array(z.object({ etape: z.string(), assertion: z.string() })),
}) satisfies z.ZodType<TestGenere>;

export const schemaBillet = z.object({
  categorie: z.enum(['Question', 'Anomalie', "Demande d'accès", 'Amélioration']),
  gravite: z.enum(['Faible', 'Moyenne', 'Élevée']),
  pgm: z.enum(ECRANS).nullable().describe("Code de l'écran concerné, pris dans la liste fournie, ou null"),
  codeMessage: z.number().int().nullable().describe('Code du message cité par le client, pris dans la liste fournie, ou null'),
  resume: z.string().describe("Deux phrases au plus, pour le collègue du soutien : la cause probable"),
  reponse: z.string().describe('Réponse complète au client, prête à relire'),
  aDemander: z.array(z.string()).describe('Questions à poser au client si une information manque'),
  fiche: z.object({ titre: z.string(), etapes: z.array(z.string()), resultat: z.string().describe('Résultat attendu si le logiciel fonctionne') }).nullable().describe("Fiche d'essai pour reproduire, seulement pour une anomalie"),
  signalements: z.array(z.string()).describe('Risques de sécurité ou de fraude, sinon vide'),
}) satisfies z.ZodType<AnalyseBillet>;

/** Le titre et le verdict sont calculés par le code : le modèle ne les rédige pas. */
export const schemaBilan = z.object({
  faits: z.array(z.string()).describe('Deux à quatre faits, chiffres recopiés des données'),
  risques: z.array(z.string()).describe('Risques avant la mise en production, vide si aucun'),
  recommandation: z.string().describe('Une phrase'),
}) satisfies z.ZodType<Omit<BilanCampagne, 'titre'>>;
