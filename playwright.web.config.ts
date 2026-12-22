import { defineConfig, devices } from '@playwright/test';

/** Mêmes parcours, exécutés sur l'édition web : le moteur tourne alors dans le navigateur. */
const site = process.env.LOGIK_SITE;
process.env.LOGIK_SESSION = 'test-results/session-web.json';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { timeout: 6_000 },
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], baseURL: site ?? 'http://127.0.0.1:4173/', viewport: { width: 1280, height: 720 }, locale: 'fr-CA', actionTimeout: 6_000, trace: 'off' },
  projects: [
    { name: 'connexion', testMatch: 'connexion.setup.ts' },
    { name: 'web', testMatch: ['parcours/*.spec.ts', 'edition/*.spec.ts', 'web/*.spec.ts'], dependencies: ['connexion'], use: { storageState: 'test-results/session-web.json' } },
  ],
  ...(site ? {} : { webServer: { command: 'node node_modules/vite/bin/vite.js preview client --mode web --outDir ../dist-web --port 4173 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4173/', reuseExistingServer: false } }),
});
