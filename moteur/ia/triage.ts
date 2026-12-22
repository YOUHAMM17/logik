import type { CategorieEchec, EchecTest, Triage, Verdict } from './contrats.ts';
import { LIBELLES_CATEGORIE } from './contrats.ts';
import { compter } from '../texte.ts';

const ACTIONS: Record<CategorieEchec, string> = {
  SESSION: 'Renouveler la session et relancer. Ne pas toucher aux sélecteurs.',
  DROITS: 'Demander les accès du compte de test, puis relancer.',
  ENVIRONNEMENT: "Attendre le retour de l'environnement, puis relancer.",
  TEST_A_ADAPTER: 'Mettre à jour le sélecteur dans les aides de test.',
  REGRESSION: 'Ouvrir un billet avec la valeur attendue et la valeur obtenue.',
  INDETERMINE: "Ouvrir la capture d'écran et rejouer le test seul.",
};

/**
 * Tri par règles, du plus englobant au plus précis. L'ordre compte : une session expirée
 * produit aussi des sélecteurs introuvables, et c'est elle la vraie cause.
 */
export function classer(e: EchecTest): Verdict {
  const p = e.preuves;
  const verdict = (categorie: CategorieEchec, justification: string): Verdict => ({ test: e.test, categorie, justification, action: ACTIONS[categorie] });
  if (!p) return verdict('INDETERMINE', "Aucune preuve n'a été recueillie au moment de l'échec.");
  const http = (statut: number) => p.http.find((h) => h.statut === statut);

  if (http(503)) return verdict('ENVIRONNEMENT', "Le serveur a répondu 503 : l'application était indisponible.");
  if (http(401) || p.avertissement?.includes('session est expirée')) {
    return verdict('SESSION', "Le serveur a répondu 401 et l'application affiche « Votre session est expirée ».");
  }
  if (http(403) || p.avertissement?.includes("n'avez pas accès")) {
    return verdict('DROITS', `Le compte de test n'a pas accès à l'écran${p.avertissement ? ` : ${p.avertissement}` : '.'}`);
  }
  if (/has been closed/.test(e.message)) return verdict('INDETERMINE', "La fenêtre s'est fermée pendant le geste : possible course entre le test et l'application. À rejouer avant de conclure.");
  const bouton = /getByRole\('button', \{ name: '([^']+)'/.exec(e.message)?.[1];
  if (bouton && p.ecransRefuses.includes(bouton)) return verdict('DROITS', `L'écran « ${bouton} » est absent du menu parce que le compte de test n'y a pas accès.`);
  const attendu = /Expected(?: string| pattern| substring)?:\s*(.+)/.exec(e.message)?.[1]?.trim();
  const recu = /Received(?: string)?:\s*(.+)/.exec(e.message)?.[1]?.trim();
  if (attendu && recu && !/<element\(s\) not found>/.test(recu)) return verdict('REGRESSION', `Page correcte, valeur incorrecte : attendu ${attendu}, obtenu ${recu}.`);
  if (p.avertissement) return verdict('REGRESSION', `L'application refuse une opération valide : ${p.avertissement}`);
  if (bouton && !p.boutons.includes(bouton)) {
    return verdict('TEST_A_ADAPTER', `Le bouton « ${bouton} » n'existe plus. Boutons visibles : ${p.boutons.join(', ') || 'aucun'}.`);
  }
  return verdict('INDETERMINE', 'Aucune règle ne correspond aux preuves recueillies.');
}

export function trierLocalement(echecs: EchecTest[]): Triage {
  const verdicts = echecs.map(classer);
  if (verdicts.length === 0) return { synthese: 'Tous les tests ont réussi.', verdicts };
  const parCause = [...Map.groupBy(verdicts, (v) => v.categorie)].sort((a, b) => b[1].length - a[1].length);
  const detail = parCause.map(([c, l]) => `${LIBELLES_CATEGORIE[c]} (${l.length})`).join(', ');
  const compte = (x: CategorieEchec) => verdicts.filter((v) => v.categorie === x).length;
  // Un échec inexpliqué interdit de conclure que l'application va bien.
  const conclusion = compte('REGRESSION') ? 'Une régression est probable.' : compte('INDETERMINE') ? `${compter(compte('INDETERMINE'), 'échec')} à examiner avant de conclure.` : "Aucun signe de régression dans l'application.";
  return {
    synthese: `${compter(verdicts.length, 'échec')}, ${compter(parCause.length, 'cause')} : ${detail}. ${conclusion}`,
    verdicts,
  };
}
