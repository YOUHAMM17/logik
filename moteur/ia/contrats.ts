/** Contrats échangés avec l'IA. Le même type sert au mode direct, enregistré et secours. */

export type ModeIA = 'direct' | 'enregistre' | 'secours';

export interface ReponseIA<T> {
  mode: ModeIA;
  donnees: T;
  /** Présent seulement si un modèle a réellement répondu. */
  appel?: { modele: string; date: string; dureeMs: number; jetonsEntree: number; jetonsSortie: number };
  /** Pourquoi le mode secours a pris le relais. */
  raison?: string;
}

export interface CauseEcart { transaction: number | null; compte: string; explication: string; verification: string }
export interface ExplicationEcart { resume: string; causes: CauseEcart[]; prochaineEtape: string }

export type CategorieEchec = 'SESSION' | 'DROITS' | 'ENVIRONNEMENT' | 'TEST_A_ADAPTER' | 'REGRESSION' | 'INDETERMINE';
export const LIBELLES_CATEGORIE: Record<CategorieEchec, string> = {
  SESSION: 'Session expirée',
  DROITS: 'Droits manquants',
  ENVIRONNEMENT: 'Environnement indisponible',
  TEST_A_ADAPTER: 'Test à adapter',
  REGRESSION: 'Régression probable',
  INDETERMINE: 'À examiner',
};

export interface PreuvesEchec {
  url: string;
  titre: string;
  /** Texte visible de la page au moment de l'échec, tronqué. */
  texte: string;
  avertissement: string | null;
  http: { statut: number; chemin: string }[];
  /** Boutons visibles : révèle un libellé renommé. */
  boutons: string[];
  /** Écrans refusés au compte de test, tels que déclarés par l'application. */
  ecransRefuses: string[];
}
export interface EchecTest { test: string; fichier: string; message: string; preuves: PreuvesEchec | null; capture?: string }
export interface Verdict { test: string; categorie: CategorieEchec; justification: string; action: string }
export interface Triage { synthese: string; verdicts: Verdict[] }

export interface TestExecute { titre: string; fichier: string; statut: 'réussi' | 'échoué' | 'ignoré'; dureeMs: number }
export interface RapportQA {
  id: string;
  date: string;
  dureeMs: number;
  /** Affiché à l'écran, mais jamais transmis au tri : le contraire serait tricher. */
  panneSimulee: string | null;
  tests: TestExecute[];
  echecs: EchecTest[];
  /** Tri par règles déterministes, toujours calculé. */
  regles: Triage;
}

export interface FicheEssai { id: string; pgm: string; titre: string; priorite: 'P1' | 'P2'; preconditions: string; etapes: string[]; resultat: string }
export interface TestGenere { code: string; hypotheses: string[]; couverture: { etape: string; assertion: string }[] }
export interface Controle { nom: string; ok: boolean; detail: string }
