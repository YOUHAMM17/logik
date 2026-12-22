import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import type { EchecTest, PreuvesEchec, RapportQA, TestExecute } from '../../moteur/ia/contrats.ts';
import { VERSION } from '../../moteur/index.ts';
import { trierLocalement } from '../../moteur/ia/triage.ts';

const COULEURS = /\u001b\[[0-9;]*m/g;

/** Produit le rapport lu par le Centre QA : résultats, preuves, captures et tri par règles. */
export default class RapporteurLogik implements Reporter {
  private debut = Date.now();
  private total = 0;
  private suite?: Suite;
  private readonly resultats = new Map<TestCase, TestResult>();
  private readonly dossier = process.env.LOGIK_RAPPORT ?? 'test-results/rapport-logik';

  onBegin(_config: FullConfig, suite: Suite): void {
    this.debut = Date.now();
    this.suite = suite;
    this.total = suite.allTests().length;
    console.log(`@@0/${this.total}`);
  }

  onTestEnd(test: TestCase, resultat: TestResult): void {
    this.resultats.set(test, resultat);
    console.log(`@@${this.resultats.size}/${this.total}`);
  }

  onEnd(_resultat: FullResult): void {
    mkdirSync(this.dossier, { recursive: true });
    const id = basename(this.dossier);
    const tests: TestExecute[] = [];
    const echecs: EchecTest[] = [];
    for (const test of this.suite?.allTests() ?? []) {
      const r = this.resultats.get(test);
      const fichier = basename(test.location.file);
      const statut = r?.status === 'passed' ? 'réussi' : !r || r.status === 'skipped' ? 'ignoré' : 'échoué';
      tests.push({ titre: test.title, fichier, statut, dureeMs: r?.duration ?? 0 });
      if (!r || statut !== 'échoué') continue;
      const piece = (nom: string) => r.attachments.find((a) => a.name === nom);
      const lire = (nom: string) => { const p = piece(nom); return p?.body ?? (p?.path ? readFileSync(p.path) : null); };
      const image = piece('capture');
      let capture: string | undefined;
      if (image) {
        const nom = `${echecs.length + 1}.png`;
        if (image.path) copyFileSync(image.path, join(this.dossier, nom)); else writeFileSync(join(this.dossier, nom), image.body!);
        capture = `${id}/${nom}`;
      }
      const brutes = lire('preuves');
      echecs.push({
        test: test.title, fichier, message: (r.error?.message ?? 'Erreur inconnue').replace(COULEURS, '').slice(0, 1_500),
        preuves: brutes ? (JSON.parse(brutes.toString()) as PreuvesEchec) : null, ...(capture ? { capture } : {}),
      });
    }
    const rapport: RapportQA = {
      id, version: VERSION, date: new Date(this.debut).toISOString(), dureeMs: Date.now() - this.debut, panneSimulee: process.env.LOGIK_PANNES || null,
      tests, echecs, regles: trierLocalement(echecs),
    };
    writeFileSync(join(this.dossier, 'rapport.json'), JSON.stringify(rapport));
  }
}
