import { traiter, type Env } from './traiter.ts';

export default { fetch: (requete: Request, env: Env) => traiter(requete, env) };
