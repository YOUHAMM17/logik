import type { BrowserContext, TestInfo } from '@playwright/test';
import type { PreuvesEchec } from '../../../moteur/ia/contrats.ts';
import { trouverEcran } from '../../../moteur/menus.ts';

export interface ReponseHttp { statut: number; chemin: string }

export async function recueillirPreuves(contexte: BrowserContext, info: TestInfo, http: ReponseHttp[]): Promise<void> {
  const page = contexte.pages().at(-1);
  if (!page || page.isClosed()) return;
  await info.attach('capture', { body: await page.screenshot(), contentType: 'image/png' });

  const vu = await page.evaluate(async () => {
    const visible = (e: Element) => (e as HTMLElement).checkVisibility();
    const jeton = sessionStorage.getItem('logik.jeton') ?? localStorage.getItem('logik.jeton');
    // Droits déclarés par l'application pour ce compte : distingue un écran refusé d'un écran disparu.
    const restrictions = jeton
      ? await fetch('./api/moteur/session.contexte', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jeton': jeton }, body: '{}' })
          .then((r) => (r.ok ? r.json() : null)).then((c: { restrictions?: string[] } | null) => c?.restrictions ?? []).catch(() => [])
      : [];
    return {
      texte: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 900),
      avertissement: document.querySelector<HTMLElement>('[role="alertdialog"] .message')?.innerText ?? null,
      boutons: [...new Set([...document.querySelectorAll('button')].filter(visible).map((b) => b.innerText.trim()).filter(Boolean))].slice(0, 60),
      restrictions,
    };
  });
  const preuves: PreuvesEchec = {
    url: new URL(page.url()).hash || '/', titre: await page.title(), texte: vu.texte, avertissement: vu.avertissement,
    http: http.slice(-10), boutons: vu.boutons,
    ecransRefuses: vu.restrictions.map((pgm) => trouverEcran(pgm)?.element.libelle ?? pgm),
  };
  await info.attach('preuves', { body: JSON.stringify(preuves), contentType: 'application/json' });
}
