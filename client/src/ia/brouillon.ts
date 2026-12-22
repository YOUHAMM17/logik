import type { SaisieFactureCap } from '../../../moteur/cap.ts';

const CLE = 'logik.brouillon';

export interface Brouillon { saisie: SaisieFactureCap; /** Contrôles en échec, rappelés dans la fiche. */ alertes: string[] }

/** Transporte la proposition et ses alertes jusqu'à la fiche facture, ouverte dans une autre fenêtre. */
export const brouillonIA = {
  deposer(b: Brouillon): void { localStorage.setItem(CLE, JSON.stringify(b)); },
  prendre(): Brouillon | null {
    const texte = localStorage.getItem(CLE);
    localStorage.removeItem(CLE);
    return texte ? (JSON.parse(texte) as Brouillon) : null;
  },
};
