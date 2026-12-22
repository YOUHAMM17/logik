import type { Contexte, Etat, Panne, Session } from './types.ts';
import { executer, ouvrirSession, semer } from './index.ts';
import { VERSION_ETAT } from './semis.ts';

/** Où l'état est conservé : fichier sur le serveur, stockage local dans le navigateur. */
export interface Persistance {
  lire(): Etat | null;
  ecrire(etat: Etat): void;
}

/**
 * Fait tourner le moteur au-dessus d'une persistance. Chaque action travaille sur une copie,
 * enregistrée seulement si elle réussit : une erreur ne laisse jamais de données à moitié modifiées.
 */
export class Hote {
  private readonly persistance: Persistance;
  private readonly horloge: () => Contexte;
  constructor(persistance: Persistance, horloge: () => Contexte) {
    this.persistance = persistance;
    this.horloge = horloge;
  }

  private charger(ctx: Contexte): Etat {
    const lu = this.persistance.lire();
    if (lu?.version === VERSION_ETAT) return lu;
    const neuf = semer(ctx);
    this.persistance.ecrire(neuf);
    return neuf;
  }

  ouvrir(p: Parameters<typeof ouvrirSession>[2]): Session {
    const ctx = this.horloge();
    const etat = structuredClone(this.charger(ctx));
    const session = ouvrirSession(etat, ctx, p);
    this.persistance.ecrire(etat);
    return session;
  }

  executer(action: string, parametres: unknown, jeton: string | null, affichee: string | null = null): unknown {
    const ctx = this.horloge();
    const etat = structuredClone(this.charger(ctx));
    const { resultat, mutation } = executer(etat, ctx, action, parametres, jeton, affichee);
    if (mutation) this.persistance.ecrire(etat);
    return resultat;
  }
}

export function lirePannes(texte: string | undefined): Set<Panne> {
  const connues: Panne[] = ['session', 'droits', 'taxe', 'libelle', 'indisponible'];
  return new Set(connues.filter((p) => texte?.split(',').includes(p)));
}
