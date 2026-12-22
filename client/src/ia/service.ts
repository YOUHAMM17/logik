import { appeler, EDITION, requete } from '../api.ts';
import type { AnalyseBillet, BilanCampagne, ExplicationEcart, RapportQA, ReponseQuestion, ReponseIA, TestGenere, Triage } from '../../../moteur/ia/contrats.ts';
import { saisieSecours, type PropositionFacture } from '../../../moteur/ia/saisie.ts';
import { expliquerLocalement } from '../../../moteur/ia/ecarts.ts';
import { TESTS_SECOURS } from '../../../moteur/ia/essais.ts';
import { ANALYSES_SECOURS, BILLETS } from '../../../moteur/ia/billets.ts';
import { questionPrete } from '../../../moteur/ia/questions.ts';
import { redigerBilan } from '../../../moteur/campagne.ts';
import type { Campagne } from '../../../moteur/types.ts';
import type { Comparaison, RapportComparable } from '../../../moteur/comparaison.ts';
import type { Criteres } from '../../../moteur/rapports.ts';
import { contexte } from '../session.ts';
import type { Reponse } from '../../../moteur/index.ts';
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
  async question(question: string): Promise<ReponseIA<ReponseQuestion>> {
    if (EDITION === 'locale') return requete('ia/question', { question });
    const prete = questionPrete(question);
    if (!prete) throw new ErreurMetier(9080, "Le mode secours ne répond qu'aux questions proposées. L'édition locale, avec une clé, répond aux vôtres.");
    return secours(await prete.repondre(appeler, contexte.value!.aujourdhui));
  },
  async billet(texte: string): Promise<ReponseIA<AnalyseBillet>> {
    if (EDITION === 'locale') return requete('ia/billet', { texte });
    const connu = BILLETS.find((b) => b.texte.trim() === texte.trim());
    if (!connu) throw new ErreurMetier(9080, "Le mode secours ne connaît que les billets d'exemple. L'édition locale, avec une clé, analyse les autres.");
    return secours(ANALYSES_SECOURS[connu.cle]!);
  },
  async bilan(campagne: Campagne): Promise<ReponseIA<BilanCampagne>> {
    return EDITION === 'locale' ? requete('ia/bilan', { campagne: campagne.id }) : secours(redigerBilan(campagne));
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
  async verser(rapport: RapportQA): Promise<Reponse<'campagne.importer'>> {
    return EDITION === 'locale' ? requete('qa/verser', { id: rapport.id }) : appeler('campagne.importer', { rapport });
  },
  lancer: (panne: string | null, fiche: string | null) => requete<EtatQA>('qa/lancer', { panne, fiche }),
  etat: () => requete<EtatQA>('qa/etat'),
};
