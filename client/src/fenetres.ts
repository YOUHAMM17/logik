import type { Router } from 'vue-router';

/** Prévient les autres fenêtres qu'une donnée a changé, pour rafraîchir les grilles ouvertes. */
const canal = new BroadcastChannel('logik');
export function signalerMaj(): void { canal.postMessage('maj'); }
export function surMaj(f: () => void): () => void {
  const ecouter = () => f();
  canal.addEventListener('message', ecouter);
  return () => canal.removeEventListener('message', ecouter);
}

/** Comme dans l'application d'origine, une fiche s'ouvre dans sa propre fenêtre. */
export function ouvrirFenetre(router: Router, route: string, largeur = 1180, hauteur = 720): void {
  const url = `${location.pathname}${location.search}${router.resolve(route).href}`;
  const gauche = Math.max(0, window.screenX + (window.outerWidth - largeur) / 2);
  const haut = Math.max(0, window.screenY + (window.outerHeight - hauteur) / 2);
  const fenetre = window.open(url, '_blank', `popup,width=${largeur},height=${hauteur},left=${gauche},top=${haut}`);
  // Fenêtre bloquée par le navigateur : on affiche la fiche à la place de la page courante.
  if (!fenetre) void router.push(route);
}

export function fermerFenetre(router: Router): void {
  if (window.opener) window.close();
  else router.back();
}
