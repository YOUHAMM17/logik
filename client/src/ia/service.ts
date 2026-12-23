import { appeler, EDITION, requete } from '../api.ts';
import type { AnalyseBillet, BilanCampagne, ExplicationEcart, RapportQA, ReponseQuestion, ReponseIA, TestGenere, Triage } from '../../../moteur/ia/contrats.ts';
import { saisieSecours, type PropositionFacture } from '../../../moteur/ia/saisie.ts';
import { expliquerLocalement } from '../../../moteur/ia/ecarts.ts';
import { rapprocherLocalement, type EntreeConciliation, type Rapprochement } from '../../../moteur/ia/banque.ts';
import { TESTS_SECOURS } from '../../../moteur/ia/essais.ts';
import { ANALYSES_SECOURS, BILLETS } from '../../../moteur/ia/billets.ts';
import { questionPrete } from '../../../moteur/ia/questions.ts';
import { redigerBilan } from '../../../moteur/campagne.ts';
import type { Campagne, Defaut } from '../../../moteur/types.ts';
import type { ConstatEssai, EtapeEssai } from '../../../moteur/ia/testeur.ts';
import type { Comparaison, RapportComparable } from '../../../moteur/comparaison.ts';
import type { Criteres } from '../../../moteur/rapports.ts';
import { FICHES } from '../../../moteur/fiches.ts';
import type { ReponseRelais } from '../../../moteur/ia/relais.ts';
import { contexte } from '../session.ts';
import { configuration, journal, poster, relais } from './relais.ts';
import type { Reponse } from '../../../moteur/index.ts';
import { ErreurMetier } from '../../../moteur/erreurs.ts';

/**
 * Porte unique vers l'IA. L'édition locale passe par son serveur. L'édition web passe par un relais
 * sans clé dans la page ; sans relais, ou s'il échoue, elle utilise le mode secours, et le dit.
 */
const SANS_RELAIS = "Aucun modèle n'est branché à ce site pour le moment.";

async function parRelais<T>(usage: string, appelerModele: () => Promise<ReponseRelais<T>>, preparee: () => T | null | Promise<T | null>, limite: string): Promise<ReponseIA<T>> {
  await configuration;
  let raison = SANS_RELAIS;
  if (relais.value) {
    try {
      const r = await appelerModele();
      journal.noter(usage, r.appel);
      return { mode: 'direct', ...r };
    } catch (e) {
      raison = (e as Error).message;
      journal.noter(usage, null, raison);
    }
  }
  const donnees = await preparee();
  if (donnees === null) throw new ErreurMetier(9080, `${raison} ${limite}`);
  return { mode: 'secours', donnees, raison };
}

export const ia = {
  async saisie(texte: string): Promise<ReponseIA<PropositionFacture>> {
    if (EDITION === 'locale') return requete('ia/saisie', { texte });
    const jour = contexte.value!.aujourdhui;
    return parRelais('saisie', async () => poster('saisie', await appeler('ia.entreeFacture', { texte })), () => saisieSecours(texte, jour), 'Le mode secours ne connaît que les trois exemples fournis.');
  },
  async conciliation(e: EntreeConciliation): Promise<ReponseIA<Rapprochement>> {
    return EDITION === 'locale' ? requete('ia/conciliation', {}) : parRelais('conciliation', () => poster('conciliation', e), () => rapprocherLocalement(e), '');
  },
  /** Sans secours : un texte de remplacement ferait croire que la photo a été lue. */
  async transcrire(image: string): Promise<string> {
    const { donnees } = await parRelais<{ texte: string }>('transcription', () => poster('transcription', { image }), () => null, 'La lecture de photo exige le modèle en direct.');
    return donnees.texte;
  },
  async ecarts(rapport: RapportComparable, criteres: Criteres, comparaison: Comparaison): Promise<ReponseIA<ExplicationEcart>> {
    return EDITION === 'locale' ? requete('ia/ecarts', { rapport, criteres }) : parRelais('ecarts', () => poster('ecarts', comparaison), () => expliquerLocalement(comparaison), '');
  },
  async triage(rapport: RapportQA): Promise<ReponseIA<Triage>> {
    // La panne simulée reste dans la page : la transmettre au tri serait tricher.
    return EDITION === 'locale' ? requete('ia/triage', { id: rapport.id }) : parRelais('triage', () => poster('triage', { echecs: rapport.echecs, regles: rapport.regles }), () => rapport.regles, '');
  },
  async generer(fiche: string): Promise<ReponseIA<TestGenere>> {
    if (EDITION === 'locale') return requete('ia/generer', { fiche });
    return parRelais('generation', async () => {
      const { contexteTest } = await import('./contexteTest.ts');
      return poster('generation', await contexteTest(FICHES.find((f) => f.id === fiche)!));
    }, () => TESTS_SECOURS[fiche] ?? null, 'Le mode secours ne connaît que quatre fiches : GL-01, CAP-01, CAP-02 et CAR-01.');
  },
  async question(question: string): Promise<ReponseIA<ReponseQuestion>> {
    if (EDITION === 'locale') return requete('ia/question', { question });
    const jour = contexte.value!.aujourdhui;
    return parRelais('question', async () => {
      const { questionParRelais } = await import('../../../moteur/ia/relais.ts');
      return questionParRelais(poster, appeler, question, jour);
    }, async () => (await questionPrete(question)?.repondre(appeler, jour)) ?? null, "Le mode secours ne répond qu'aux questions proposées.");
  },
  async essai(fiche: string, defaut: Defaut | null, surEtape: (e: EtapeEssai) => void): Promise<ReponseIA<ConstatEssai>> {
    if (EDITION === 'locale') return requete('ia/essai', { fiche, defaut });
    return parRelais('essai', async () => {
      const { essaiParRelais } = await import('../../../moteur/ia/relais.ts');
      return essaiParRelais(poster, FICHES.find((f) => f.id === fiche)!, contexte.value!.aujourdhui, defaut, surEtape);
    }, () => null, "Le testeur IA n'a pas de mode secours : un constat inventé ne vaudrait rien.");
  },
  async billet(texte: string): Promise<ReponseIA<AnalyseBillet>> {
    if (EDITION === 'locale') return requete('ia/billet', { texte });
    const connu = BILLETS.find((b) => b.texte.trim() === texte.trim());
    return parRelais('billet', () => poster('billet', { texte }), () => (connu ? ANALYSES_SECOURS[connu.cle]! : null), "Le mode secours ne connaît que les billets d'exemple.");
  },
  async bilan(campagne: Campagne): Promise<ReponseIA<BilanCampagne>> {
    if (EDITION === 'locale') return requete('ia/bilan', { campagne: campagne.id });
    const { titre, ...prepare } = redigerBilan(campagne);
    const r = await parRelais<Omit<BilanCampagne, 'titre'>>('bilan', () => poster('bilan', campagne), () => prepare, '');
    return { ...r, donnees: { titre, ...r.donnees } };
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
