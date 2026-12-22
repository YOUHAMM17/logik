import type { FicheEssai } from '../../../moteur/types.ts';
import { fichierEcran, libellesDe } from '../../../moteur/ia/demandes.ts';
import aides from '../../../tests/e2e/aides/index.ts?raw';

const sources = import.meta.glob<string>('../fiches/*.vue', { query: '?raw', import: 'default' });

/** Sources réelles jointes à une demande de test. Chargé seulement au besoin : ces textes n'alourdissent pas la page. */
export async function contexteTest(fiche: FicheEssai): Promise<{ fiche: FicheEssai; aides: string; libelles: string[] }> {
  const fichier = fichierEcran(fiche.pgm);
  const source = fichier ? await sources[`../fiches/${fichier}.vue`]?.() : undefined;
  return { fiche, aides, libelles: source ? libellesDe(source) : [] };
}
