# Logik

Prototype de logiciel comptable (grand livre, comptes à payer, comptes à recevoir, paie) avec assistance IA et centre QA intégré. **Toutes les données sont fictives.** Projet personnel, non affilié à un éditeur de logiciel.

**Essayer en ligne : https://logik-ia.ec091334.workers.dev/**

## Par où commencer

Sur l'accueil, « Suivez une visite guidée selon votre métier » : direction, comptabilité, soutien, assurance qualité ou développement. Trois à cinq minutes chacune.

## Ce que Logik démontre

| Fonction | Principe |
|---|---|
| Questions à Logik | Une question en français, une réponse avec les tableaux d'où elle sort, selon les droits de la personne |
| Billets de soutien | L'IA propose une cause et une réponse ; un vrai défaut devient une fiche d'essai pour la QA |
| Tour de roue | Les tests automatisés cochent les fiches répétitives ; l'avis de mise en production est calculé par une règle |
| Saisie assistée de facture | L'IA lit la facture, même en photo, le code contrôle, l'humain approuve |
| Conciliation bancaire | Le code apparie le certain, l'IA propose pour le reste, la personne règle ; l'écart doit tomber à zéro |
| Testeur IA | L'IA exécute une fiche d'essai sur une copie isolée ; on y cache un défaut et le code dit si elle l'a trouvé |
| Comparaison d'environnements | Le code trouve l'écart jusqu'à la transaction, l'IA l'explique |
| Centre QA | Playwright tourne sur une copie isolée où l'on injecte une panne ; le tri distingue session expirée, droits, test à adapter et vraie régression |
| Générateur de tests | Une fiche d'essai manuelle devient un test Playwright, relu avant exécution |
| Contrôles internes | Approbation à deux personnes, fin de période contrôlée, piste d'audit avant et après |

## Deux éditions, un seul moteur

| | Édition web | Édition locale |
|---|---|---|
| Installation | Aucune | Node 22.13 ou plus récent |
| Données | Dans votre navigateur | Dans le dossier `donnees/` |
| IA | Modèle ouvert par le relais s'il est branché, sinon mode secours, identifié comme tel | En direct si un accès est configuré |
| Playwright | Exécutions réelles enregistrées | Exécuté devant vous |

## Le site et son IA en direct

Le site et son relais (`relais/`) sont hébergés gratuitement par Cloudflare, à la même adresse. Le relais interroge un modèle ouvert (Gemma 4 26B). Il n'y a aucune clé dans la page. Le plan gratuit donne 10 000 neurones par jour ; au-delà, les appels sont refusés, jamais facturés, et Logik passe en mode secours.

1. Créer un compte sur [dash.cloudflare.com](https://dash.cloudflare.com/sign-up), plan gratuit.
2. **Workers & Pages**, **Create application**, **GitHub**, puis choisir ce dépôt.
3. Laisser le nom `logik-ia`, vider **Build command**, garder `npx wrangler deploy`, puis **Save and Deploy**.
4. Ouvrir l'adresse en `workers.dev`. `client/public/relais.json` vaut « / » : le site trouve son relais tout seul.

Ensuite, chaque envoi sur `main` publie le site et le relais. Le dépôt peut être privé. Au banc d'essai, Gemma 4 26B réussit 19 tâches sur 23, en 4 secondes environ chacune. Pour le noter de nouveau :

```bash
LOGIK_RELAIS=https://logik-ia.exemple.workers.dev npm run evaluer
```

Au testeur IA, le même modèle rend le bon constat dans 16 essais sur 17, et trouve les 4 défauts cachés. Pour refaire la mesure :

```bash
LOGIK_RELAIS=https://logik-ia.exemple.workers.dev node --import tsx scripts/evaluer-13.ts conciliation essais
```

## Installer l'édition locale

Une commande à la fois, dans PowerShell ou un terminal :

```bash
git clone https://github.com/YOUHAMM17/logik.git
cd logik
npm install
npx playwright install chromium
npm run demo
```

Ouvrir ensuite http://localhost:4000. Le serveur n'accepte que les connexions de ce poste.

Si le téléchargement de Chromium est bloqué, copier `.env.example` vers `.env` et y mettre `LOGIK_NAVIGATEUR=chrome` pour utiliser le Chrome installé.

## Activer l'IA en direct

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

La clé peut aussi se mettre dans le fichier `.env`, qui n'est jamais publié. À savoir :

- L'usage est facturé par Anthropic. Chaque appel est inscrit, avec son coût estimé, dans Logik IA, Journal des appels IA.
- Le modèle par défaut est `claude-opus-5-6` ; la variable `LOGIK_MODELE` le remplace. Ce modèle exige une conservation des données de 30 jours chez Anthropic.
- Si le modèle refuse une demande pour des raisons de sécurité, l'API la reprend automatiquement avec un modèle de relève (paramètre `fallbacks`).
- Sans accès, sans réseau ou en cas d'erreur, Logik rejoue la dernière vraie réponse enregistrée pour la même demande, sinon il passe en mode secours. Une réponse à une question n'est jamais rejouée, car les données ont pu changer. L'écran dit toujours d'où vient la réponse.

N'y mettez pas de vraies factures : c'est un prototype.

## Ou utiliser un modèle ouvert, sans clé ni frais

Logik peut aussi faire travailler un petit modèle ouvert, servi sur le poste par [Ollama](https://ollama.com/download). Rien n'est envoyé à un fournisseur d'IA.

```bash
ollama pull qwen3.5:4b
```

Puis, dans le fichier `.env` :

```text
LOGIK_FOURNISSEUR=local
LOGIK_MODELE=qwen3.5:4b
```

Les consignes, les schémas et les contrôles sont les mêmes qu'avec Claude ; seul le modèle change. Un modèle de Hugging Face au format GGUF fonctionne aussi, sous la forme `hf.co/organisation/modele`.

Six petits modèles ont fait les mêmes 23 tâches. Qwen3.5 4B (3,3 Go) arrive premier avec 14 réponses justes, dont 5 factures sur 5 ; Logik signale 7 de ses 9 erreurs. Il ne suffit pas pour répondre seul aux billets du soutien : 1 sur 6. Le détail est dans Logik IA, Banc d'essai des modèles.

- Sans carte graphique, comptez environ une minute par demande. Au-delà de 5 minutes, Logik passe en mode secours ; la variable `LOGIK_PATIENCE_MIN` allonge ce délai.
- Pour essayer un autre modèle : `node --import tsx scripts/evaluer.ts`, avec les mêmes variables.

Pour mesurer un modèle sur les vraies tâches de Logik :

```bash
npm run evaluer
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run demo` | Construit l'interface et démarre Logik |
| `npm test` | Tests unitaires du moteur |
| `npm run test:e2e` | Scénarios Playwright sur l'édition locale |
| `npm run test:web` | Mêmes scénarios sur l'édition web (après `npm run build:web`) |
| `npm run verifier` | Types, tests et scénarios des deux éditions |
| `npm run rapports` | Réenregistre les exécutions montrées dans l'édition web |
| `npm run evaluer` | Note le modèle d'IA configuré sur 19 cas dont la bonne réponse est connue |
| `npm run mesures` | Recompte les chiffres de la page « Comment Logik a été construit » |

## Organisation du code

```text
moteur/    Règles comptables, rapports, comparaison, tri. Aucune dépendance, aucun accès au système
client/    Interface Vue 3
serveur/   Serveur local : persistance, appels à l'IA, lancement de Playwright
tests/     Tests unitaires (Vitest) et scénarios (Playwright)
```

Voir aussi [l'architecture](docs/ARCHITECTURE.md), [le scénario de démonstration](docs/DEMO.md) et [les prochaines étapes](docs/SUITE.md).
