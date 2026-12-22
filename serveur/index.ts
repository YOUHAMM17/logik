import { creerApp } from './app.ts';
import { config } from './config.ts';

const app = creerApp();
try {
  await app.listen({ port: config.port, host: '127.0.0.1' });
  console.log(`Logik est prêt : http://localhost:${config.port}`);
  console.log(config.ia ? `IA en direct : ${config.modele}${config.fournisseur === 'local' ? ' (modèle local, par Ollama)' : ''}` : 'IA : mode secours (aucun accès configuré, voir README.md)');
} catch (e) {
  const occupe = (e as { code?: string }).code === 'EADDRINUSE';
  console.error(occupe ? `Le port ${config.port} est déjà utilisé. Fermez l'autre Logik ou choisissez un autre port avec la variable PORT.` : e);
  process.exit(1);
}
