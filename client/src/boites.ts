import { ref } from 'vue';

export interface Boite {
  genre: 'avertissement' | 'question' | 'information';
  message: string;
  code?: number;
  boutons: string[];
  fermer: (bouton: string) => void | Promise<void>;
}

export const boite = ref<Boite | null>(null);

function afficher(b: Omit<Boite, 'fermer'>): Promise<string> {
  return new Promise((resoudre) => {
    boite.value = { ...b, fermer: (bouton) => { boite.value = null; resoudre(bouton); } };
  });
}

export const informer = (message: string) => afficher({ genre: 'information', message, boutons: ['Ok'] });
export const demander = (message: string, ...boutons: string[]) => afficher({ genre: 'question', message, boutons });

/** Affiche une erreur métier. Session expirée et changement de compagnie ont leur propre boîte, gérée par l'application. */
export async function avertir(e: unknown): Promise<void> {
  const { message, code, statut } = e as { message: string; code?: number; statut?: number };
  if (statut === 401 || statut === 409) return;
  await afficher({ genre: 'avertissement', message, ...(code ? { code } : {}), boutons: ['Ok'] });
}
