import { essaiParRelais, type Poster, type ReponseRelais } from '../moteur/ia/relais.ts';
import { FICHES_ESSAYABLES, verdictAttendu } from '../moteur/ia/testeur.ts';
import { verifierReglement, type Rapprochement } from '../moteur/ia/banque.ts';
import { DEFAUTS } from '../moteur/ia/testeur.ts';
import type { Defaut } from '../moteur/types.ts';
import { monter } from '../tests/unitaires/aides.ts';

/**
 * Éprouve le testeur IA et la conciliation avec le vrai modèle du relais.
 * Utilisation : LOGIK_RELAIS=https://… node --import tsx scripts/evaluer-13.ts [conciliation] [essais] [détails]
 */
const adresse = process.env.LOGIK_RELAIS!.replace(/\/$/, '');
const JOUR = '2026-12-15';
const quoi = process.argv.slice(2);
const poster: Poster = async <T>(usage: string, corps: unknown) => {
  const r = await fetch(`${adresse}/ia/${usage}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  const c = await r.json() as T & { message?: string };
  if (!r.ok) throw new Error(c.message);
  return c;
};

if (quoi.includes('conciliation')) {
  const m = monter();
  m.appeler('conciliation.importer', { csv: m.appeler('conciliation.lire', {}).exemple! });
  const e = m.appeler('conciliation.lire', {}).pourIA!;
  const r = await poster<ReponseRelais<Rapprochement>>('conciliation', e);
  for (const p of r.donnees.propositions) console.log(e.lignes.find((l) => l.no === p.ligne)!.description, '->', p.action, p.transactions, p.compte, verifierReglement(e, p).ok ? 'cohérent' : 'INCOHÉRENT', '|', p.explication);
  console.log(`${(r.appel.dureeMs / 1000).toFixed(1)} s, ${r.appel.jetonsEntree + r.appel.jetonsSortie} jetons`);
}

if (quoi.includes('essais')) {
  const cas: [string, Defaut | null][] = [...FICHES_ESSAYABLES.map((f): [string, null] => [f.id, null]), ...DEFAUTS.flatMap((d) => d.fiches.map((f): [string, Defaut] => [f, d.cle]))];
  let justes = 0;
  // Trois à la fois : assez vite, sans dépasser la limite du relais.
  const file = [...cas];
  await Promise.all([1, 2, 3].map(async () => {
    for (let c = file.shift(); c; c = file.shift()) {
      const [id, defaut] = c;
      const attendu = verdictAttendu(id, defaut);
      const debut = Date.now();
      try {
        const r = await essaiParRelais(poster, FICHES_ESSAYABLES.find((f) => f.id === id)!, JOUR, defaut, () => undefined);
        const ok = r.donnees.verdict === attendu;
        if (ok) justes++;
        console.log(ok ? 'JUSTE' : 'FAUX ', id, defaut ?? '-', `${r.donnees.verdict} (attendu ${attendu})`, `${r.donnees.etapes.length} gestes`, `${Math.round((Date.now() - debut) / 1000)} s`, `${r.appel.jetonsEntree + r.appel.jetonsSortie} jetons`, '|', r.donnees.obtenu.slice(0, 160));
        if (!ok || quoi.includes('détails')) for (const e of r.donnees.etapes) console.log('     ', e.outil, JSON.stringify(e.parametres).slice(0, 200), '=>', e.reponse.slice(0, 200));
      } catch (e) { console.log('ERREUR', id, defaut ?? '-', (e as Error).message); }
    }
  }));
  console.log(`${justes} / ${cas.length}`);
}
