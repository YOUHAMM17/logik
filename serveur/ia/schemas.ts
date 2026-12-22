import { z } from 'zod';
import type { ExplicationEcart, TestGenere, Triage } from '../../moteur/ia/contrats.ts';
import type { PropositionFacture } from '../../moteur/ia/saisie.ts';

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
    taxable: z.boolean(),
    montant: z.number().describe('Montant avant taxes, en dollars'),
  })),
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
