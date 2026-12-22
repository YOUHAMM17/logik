import { ref } from 'vue';
import { appeler, jeton } from './api.ts';
import type { Reponse } from '../../moteur/index.ts';

export type ContexteSession = Reponse<'session.contexte'>;
export const contexte = ref<ContexteSession | null>(null);

export async function chargerContexte(): Promise<void> {
  if (!jeton.lire()) { contexte.value = null; return; }
  contexte.value = await appeler('session.contexte', {});
  document.documentElement.dataset.theme = contexte.value.environnement;
}

export function periodeCourante(): string {
  return contexte.value!.aujourdhui.slice(0, 7);
}
