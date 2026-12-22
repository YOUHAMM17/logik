import { computed, onMounted, ref, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { fermerFenetre, signalerMaj } from '../fenetres.ts';
import { erreur } from '../../../moteur/erreurs.ts';
import type { Reponse } from '../../../moteur/index.ts';

export type Listes = Reponse<'listes.lire'>;

/** Cycle de vie commun des fiches : charger, suivre les modifications, enregistrer, fermer. */
export function utiliserFiche<T>(charger: (listes: Listes) => Promise<T> | T, sauver: (valeur: T) => Promise<unknown>) {
  const router = useRouter();
  const fiche = ref(null) as Ref<T | null>;
  const listes = ref<Listes | null>(null);
  const initial = ref('');
  const modifie = computed(() => fiche.value !== null && JSON.stringify(fiche.value) !== initial.value);

  onMounted(async () => {
    try {
      listes.value = await appeler('listes.lire', {});
      fiche.value = await charger(listes.value);
      initial.value = JSON.stringify(fiche.value);
    } catch (e) { await avertir(e); }
  });

  let occupe = false;
  /** Retourne vrai si l'enregistrement a réussi ; la fenêtre se ferme alors d'elle-même. */
  async function enregistrer(): Promise<boolean> {
    if (occupe || fiche.value === null) return false;
    const invalide = document.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalide) {
      await avertir(erreur('SAISIE_MONTANT', invalide.value));
      invalide.focus();
      return false;
    }
    occupe = true;
    try {
      await sauver(fiche.value);
      signalerMaj();
      fermerFenetre(router);
      return true;
    } catch (e) {
      // Après un succès, « occupe » reste vrai : un second clic ne doit pas inscrire deux fois.
      occupe = false;
      await avertir(e);
      return false;
    }
  }
  return { fiche, listes, modifie, enregistrer };
}

/** Exécute une action secondaire (annulation, par exemple), puis ferme la fiche. */
export async function agirPuisFermer(router: ReturnType<typeof useRouter>, action: () => Promise<unknown>): Promise<void> {
  try { await action(); signalerMaj(); fermerFenetre(router); } catch (e) { await avertir(e); }
}
