# Architecture

## Vue d'ensemble

```text
             client/ (Vue 3)
                  |
        appeler('facturesCap.enregistrer', …)
          /                        \
  Édition web                 Édition locale
  Hote + localStorage         serveur/ : Hote + fichier JSON
          \                        /
           moteur/ : executer(etat, contexte, action, parametres, jeton)
```

Le moteur est une fonction pure de l'état : il reçoit les données, l'heure et les pannes à simuler, et ne touche ni au réseau ni au disque. C'est ce qui permet de le faire tourner aux deux endroits et de le tester en deux secondes.

## Règles qui ne souffrent pas d'exception

1. **Toute écriture passe par `ecrire()`** (`moteur/ecritures.ts`) : au moins deux lignes, comptes actifs, période ouverte, débits égaux aux crédits.
2. **On n'efface jamais une transaction.** Une annulation inscrit l'écriture inverse.
3. **Les montants sont des entiers, en cents.** Plafond : 999 999 999,99.
4. **Une action réussit au complet ou ne change rien.** `Hote` travaille sur une copie de l'état.
5. **L'accès est vérifié par le moteur**, pas seulement par le menu.
6. **Une fenêtre n'écrit que là où elle l'affiche.** Chaque onglet a sa session ; si la compagnie a changé ailleurs, le moteur refuse.
7. **Une facture de 5 000,00 $ ou plus exige deux personnes.** Celle qui l'a saisie ne peut pas l'approuver, même administratrice.
8. **Une période ne se ferme que si les contrôles bloquants passent**, qu'on parte de l'assistant ou de la fiche de la période.
9. **La piste d'audit est déduite, pas déclarée.** `executer()` compare les données avant et après chaque action : une nouvelle fonction ne peut pas oublier de s'y inscrire. On n'y lit pas les gestes faits dans un écran auquel on n'a pas accès.
10. **Chaque message porte un numéro stable** (série 9000), sur lequel les tests s'appuient.

## Place de l'IA

| Usage | Ce que fait le code | Ce que fait l'IA | Garde-fou |
|---|---|---|---|
| Saisie | Recalcule taxes et total, vérifie comptes et doublons | Lit le texte | Un montant absent du texte est signalé ; enregistrer exige alors une confirmation |
| Écarts | Compare comptes, colonnes et transactions | Explique | Transaction inexistante citée : réponse écartée |
| Tri | Recueille les preuves, applique des règles | Donne un second avis | Le nom de la panne n'est jamais transmis |
| Questions | Offre trois outils en lecture seule, calcule sommes et regroupements | Choisit les outils et rédige | Droits de la personne appliqués ; montant absent des tableaux signalé |
| Billets | Vérifie l'écran et le message cités, repère une promesse de délai | Classe, explique, rédige | Le soutien relit et envoie lui-même |
| Bilan de campagne | Calcule le verdict et les chiffres | Raconte | Le titre et le verdict ne viennent jamais de l'IA |
| Tests | Contrôle imports, appels, assertions, syntaxe | Rédige | Relecture humaine obligatoire avant exécution |

Le contrôle statique des tests générés écarte les erreurs courantes. Ce n'est pas un bac à sable : un test approuvé s'exécute avec les droits de la personne qui l'a approuvé.

Le contenu d'une facture est traité comme une donnée. Même si l'IA obéissait à une instruction cachée, le moteur refuserait l'imputation à un compte de banque ou de contrôle.

### Choix du modèle

`moteur/ia/demandes.ts` contient toutes les consignes, partagées par les deux éditions. Dans l'édition locale, `serveur/ia/client.ts` est le seul passage vers l'IA. Derrière, deux fournisseurs : Claude (`@anthropic-ai/sdk`) ou un modèle ouvert servi par Ollama (`serveur/ia/local.ts`). Aucun usage ne sait lequel répond. Les garde-fous ne dépendent donc pas de la qualité du modèle : un petit modèle qui se trompe est arrêté par les mêmes contrôles.

### Relais de l'édition web

`relais/` est un Worker Cloudflare qui appelle un modèle ouvert. Quatre choix le protègent :

- **Il n'est pas une porte ouverte vers un modèle.** Le site envoie une facture ou un billet, jamais une consigne ; les consignes sont dans le relais.
- **Il voit une photo le temps de la transcrire.** La page la réduit et la redessine avant l'envoi, ce qui efface ses métadonnées. Le texte obtenu passe ensuite par les mêmes contrôles qu'une facture tapée.
- **Il ne voit pas la base.** Pour une question, le modèle demande une lecture et c'est la page qui l'exécute, avec les droits de la personne.
- **Il ne peut rien coûter.** Le plan gratuit refuse les appels au-delà de l'allocation du jour, et chaque visiteur a une limite par minute.

`client/public/relais.json` contient son adresse. Vide, le site reste en mode secours. Les tests de bout en bout la vident toujours : aucun n'appelle le vrai modèle.

## Centre QA

`serveur/qa.ts` lance Playwright dans un processus séparé. `playwright.config.ts` démarre alors une copie de Logik sur un port libre, avec une base neuve, une date figée au 15 décembre 2026 et la panne choisie. La démonstration en cours n'est jamais touchée.

En cas d'échec, `tests/e2e/aides/preuves.ts` recueille l'adresse, l'avertissement affiché, les réponses HTTP, les boutons visibles et les écrans refusés. Ces preuves alimentent `moteur/ia/triage.ts`.

### Testeur IA

`moteur/ia/testeur.ts` crée une copie de Logik en mémoire et donne au modèle une vingtaine d'outils, un par geste. Quatre principes :

- **C'est le vrai moteur.** Un refus vient des mêmes règles que chez l'utilisateur, avec le même numéro de message.
- **Le défaut caché ne quitte pas la page.** Le relais reçoit le numéro de la fiche, rien d'autre ; un test le vérifie.
- **Le journal est tenu par le code.** Le constat de l'IA se compare aux réponses réelles, geste par geste.
- **Le code connaît le corrigé.** Il annonce un défaut trouvé, un défaut manqué ou une fausse alerte. Sans défaut caché, la personne relit, puis note le constat à son nom.

L'essai porte sur les règles, pas sur l'écran : un bouton mal placé ne sera pas vu. Playwright reste nécessaire.

## Conciliation bancaire

`moteur/conciliation.ts` prouve l'égalité « solde du relevé + mouvements en circulation = solde du grand livre ». Trois niveaux :

1. **Certain** : même montant, dates voisines, un seul candidat. Le code apparie seul.
2. **Calculable** : deux ou trois encaissements totalisent exactement un dépôt. Le code propose.
3. **Ambigu** : l'IA propose, `verifierReglement()` refait l'addition, la personne décide.

Le relevé est relu ligne par ligne : un fichier tronqué ou modifié est refusé. Toute différence passe par `ecrire()`, dans un compte de revenu ou de dépense.

## Tour de roue

`moteur/fiches.ts` contient le catalogue des essais. Chaque fiche automatisée cite le titre exact de ses tests Playwright, et un test unitaire vérifie que ces titres existent. `moteur/campagne.ts` verse un passage du Centre QA dans la campagne :

- une régression probable met la fiche en échec ; une session expirée ou un environnement en panne la bloque seulement ;
- le constat d'un testeur n'est jamais remplacé par celui d'une machine ;
- une exécution ne vaut que pour la version de Logik qu'elle a testée, et tous les tests d'une fiche doivent avoir tourné ;
- le versement est réservé à l'administrateur, et l'édition locale lit le rapport sur son disque plutôt que d'accepter un contenu envoyé ;
- l'avis est « prêt » si toutes les fiches P1 sont réussies et qu'aucune fiche n'est en échec.

## Sécurité de l'édition locale

- Écoute sur `127.0.0.1` seulement ; hôtes et origines étrangers refusés.
- Le Centre QA et l'approbation de tests sont réservés au profil administrateur.
- La clé d'accès à l'IA reste sur le serveur local, jamais dans l'interface.

Les profils n'ont pas de mot de passe. C'est acceptable pour une démonstration sur un seul poste, pas pour un usage réel.
