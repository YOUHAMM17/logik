import { EDITION, requete } from '../api.ts';
import type { ExplicationEcart, RapportQA, ReponseIA, TestGenere, Triage } from '../../../moteur/ia/contrats.ts';
import { saisieSecours, type PropositionFacture } from '../../../moteur/ia/saisie.ts';
import { expliquerLocalement } from '../../../moteur/ia/ecarts.ts';
import { TESTS_SECOURS } from '../../../moteur/ia/essais.ts';
import type { Comparaison, RapportComparable } from '../../../moteur/comparaison.ts';
import type { Criteres } from '../../../moteur/rapports.ts';
import { contexte } from '../session.ts';
import { ErreurMetier } from '../../../moteur/erreurs.ts';

/**
 * Porte unique vers l'IA. L'édition web n'a pas de serveur, donc pas de clé :
 * elle utilise toujours le mode secours, et le dit.
 */
const RAISON_WEB = "L'édition web n'appelle aucune IA : une clé d'accès ne doit jamais se trouver dans un site public.";
const secours = <T>(donnees: T): ReponseIA<T> => ({ mode: 'secours', donnees, raison: RAISON_WEB });

export const ia = {
  async saisie(texte: string): Promise<ReponseIA<PropositionFacture>> {
    if (EDITION === 'locale') return requete('ia/saisie', { texte });
    const p = saisieSecours(texte, contexte.value!.aujourdhui);
    if (!p) throw new ErreurMetier(9080, "Le mode secours ne connaît que les trois exemples fournis. L'édition locale, avec une clé, lit n'importe quelle facture.");
    return secours(p);
  },
  async ecarts(rapport: RapportComparable, criteres: Criteres, comparaison: Comparaison): Promise<ReponseIA<ExplicationEcart>> {
    return EDITION === 'locale' ? requete('ia/ecarts', { rapport, criteres }) : secours(expliquerLocalement(comparaison));
  },
  async triage(rapport: RapportQA): Promise<ReponseIA<Triage>> {
    return EDITION === 'locale' ? requete('ia/triage', { id: rapport.id }) : secours(rapport.regles);
  },
  async generer(fiche: string): Promise<ReponseIA<TestGenere>> {
    return EDITION === 'locale' ? requete('ia/generer', { fiche }) : secours(TESTS_SECOURS[fiche]!);
  },
};

export interface EtatQA { id: string | null; enCours: boolean; panne: string | null; termines: number; total: number; dernier: string | null }

export const qa = {
  async rapports(): Promise<RapportQA[]> {
    if (EDITION === 'locale') return requete('qa/rapports');
    const r = await fetch('./rapports/index.json');
    return r.ok ? (await r.json() as RapportQA[]) : [];
  },
  capture: (chemin: string) => (EDITION === 'locale' ? `./api/qa/captures/${chemin}` : `./rapports/${chemin}`),
  lancer: (panne: string | null, fiche: string | null) => requete<EtatQA>('qa/lancer', { panne, fiche }),
  etat: () => requete<EtatQA>('qa/etat'),
};
