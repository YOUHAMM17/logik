import type { SaisieFactureCap } from '../../../moteur/cap.ts';

const CLE = 'logik.brouillon';

/** Transporte la proposition vérifiée jusqu'à la fiche facture, ouverte dans une autre fenêtre. */
export const brouillonIA = {
  deposer(b: SaisieFactureCap): void { localStorage.setItem(CLE, JSON.stringify(b)); },
  prendre(): SaisieFactureCap | null {
    const texte = localStorage.getItem(CLE);
    localStorage.removeItem(CLE);
    return texte ? (JSON.parse(texte) as SaisieFactureCap) : null;
  },
};
