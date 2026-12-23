# Logik : consignes pour Claude Code

Prototype comptable avec IA et centre QA. Données fictives, site public. Un envoi sur `main` publie le site.

## Vérifier son travail

- `npm run types && npm test` après chaque changement (quelques secondes)
- `npm run build && npx playwright test --project parcours` pour l'interface
- `npm run verifier` avant de publier : les deux éditions doivent passer
- Après un changement qui touche les parcours ou le tri : `npm run rapports`, puis `npm run mesures`

## Règles

- Code, commentaires, messages et commits en français.
- `moteur/` reste pur : aucun import de Node, de Vue ou du navigateur, et l'heure vient du contexte.
- Toute écriture comptable passe par `ecrire()`. On annule par écriture inverse, on n'efface jamais.
- Montants en cents, entiers. Affichage par `formater()`, lecture par `lireMontant()`.
- Un nouveau message d'erreur s'ajoute à `MESSAGES`, avec un numéro neuf.
- Changer la forme de l'état impose d'incrémenter `VERSION_ETAT`.
- Une facture au-dessus du seuil passe par l'approbation ; un contrôle de fin de période s'ajoute dans `controlerPeriode()`.
- Une fiche d'essai cite le titre exact de ses tests. Renommer un test impose de corriger `moteur/fiches.ts`.
- Une consigne d'IA vit dans `moteur/ia/demandes.ts`, jamais dans la page : le relais et le serveur la partagent.
- L'IA propose, le code contrôle, l'humain approuve. Toute réponse affiche sa provenance.
- Un test s'appuie sur le rôle ou le libellé ; les sélecteurs vivent dans `tests/e2e/aides/`. Aucune pause fixe, au moins une assertion.

## À ne jamais faire

- Mettre une vraie donnée, un vrai nom de client ou un mot de passe dans le dépôt.
- Mettre une clé d'accès dans `client/` ou dans l'édition web.
- Transmettre au tri le nom de la panne simulée.
- Affaiblir un test pour le faire passer.
