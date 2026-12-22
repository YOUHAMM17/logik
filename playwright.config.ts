import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** La suite démarre sa propre copie de Logik : base neuve, date figée, IA désactivée. */
const port = Number(process.env.LOGIK_PORT_TEST ?? 4100);
const donnees = join(tmpdir(), `logik-e2e-${port}`);
const session = join(donnees, 'session.json');
process.env.LOGIK_SESSION = session;
const canal = process.env.LOGIK_NAVIGATEUR;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 25_000,
  expect: { timeout: 4_000 },
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    ...(canal ? { channel: canal } : {}),
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 720 },
    locale: 'fr-CA',
    actionTimeout: 4_000,
    trace: 'off',
  },
  projects: [
    { name: 'connexion', testMatch: 'connexion.setup.ts' },
    { name: 'parcours', testDir: 'tests/e2e/parcours', dependencies: ['connexion'], use: { storageState: session } },
    { name: 'generes', testDir: 'tests/e2e/generes', dependencies: ['connexion'], use: { storageState: session } },
    { name: 'edition', testDir: 'tests/e2e/edition', dependencies: ['connexion'], use: { storageState: session } },
  ],
  webServer: {
    command: 'node --import tsx serveur/index.ts',
    url: `http://127.0.0.1:${port}/api/sante`,
    reuseExistingServer: false,
    env: { PORT: String(port), LOGIK_DONNEES: join(donnees, `base-${process.pid}`), LOGIK_DATE: '2026-12-15', LOGIK_IA: 'non', LOGIK_PANNES: process.env.LOGIK_PANNES ?? '' },
  },
});
