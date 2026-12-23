import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { demandeEssai } from '../../moteur/ia/testeur.ts';
import type { Campagne, Defaut, DonneesCompagnie, FicheEssai } from '../../moteur/types.ts';
import type { Comparaison } from '../../moteur/comparaison.ts';
import type { BilanCampagne, RapportQA, ReponseIA } from '../../moteur/ia/contrats.ts';
import type { Lecteur } from '../../moteur/ia/questions.ts';
import { redigerBilan } from '../../moteur/campagne.ts';
import { entreeFacture } from '../../moteur/ia/saisie.ts';
import type { EntreeConciliation } from '../../moteur/ia/banque.ts';
import { verifierCode } from '../../moteur/ia/essais.ts';
import { demandeBilan, demandeBillet, demandeEcarts, demandeFacture, demandeQuestion, demandeRapprochement, demandeTest, demandeTriage, fichierEcran, libellesDe } from '../../moteur/ia/demandes.ts';
import { RACINE } from '../config.ts';
import { consulter, demander } from './client.ts';

export const lireFacture = (d: DonneesCompagnie, texte: string, aujourdhui: string) => demander(demandeFacture(entreeFacture(d, texte, aujourdhui)));
export const rapprocher = (e: EntreeConciliation) => demander(demandeRapprochement(e));
export const expliquerEcarts = (c: Comparaison) => demander(demandeEcarts(c));
export const trierEchecs = (r: RapportQA) => demander(demandeTriage(r));
export const analyserBillet = (texte: string) => demander(demandeBillet(texte));
/** Répond avec des outils en lecture seule, qui passent par les droits de l'utilisateur. */
export const repondreQuestion = (lire: Lecteur, question: string, jour: string) => consulter(demandeQuestion(lire, question, jour));

/** Contrôles du moteur, plus l'analyse syntaxique par le compilateur TypeScript. */
export function controlerCode(code: string) {
  const { diagnostics = [] } = ts.transpileModule(code, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  return [...verifierCode(code), {
    nom: 'Syntaxe', ok: diagnostics.length === 0,
    detail: diagnostics.length ? ts.flattenDiagnosticMessageText(diagnostics[0]!.messageText, ' ') : 'TypeScript valide',
  }];
}

/** Réservé au serveur : la page suit les étapes à la fin, pas en direct. */
export const essayerFiche = (fiche: FicheEssai, jour: string, defaut: Defaut | null) => consulter(demandeEssai(fiche, jour, defaut));

export function genererTest(fiche: FicheEssai) {
  const fichier = fichierEcran(fiche.pgm);
  const lireSource = (chemin: string) => readFileSync(join(RACINE, chemin), 'utf8');
  return demander(demandeTest({ fiche, aides: lireSource('tests/e2e/aides/index.ts'), libelles: fichier ? libellesDe(lireSource(`client/src/fiches/${fichier}.vue`)) : [] }, controlerCode));
}

/** Le verdict est calculé ; l'IA ne fait que le raconter à la direction. */
export async function rediger(c: Campagne): Promise<ReponseIA<BilanCampagne>> {
  const r = await demander(demandeBilan(c));
  return { ...r!, donnees: { titre: redigerBilan(c).titre, ...r!.donnees } };
}
