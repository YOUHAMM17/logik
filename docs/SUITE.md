# Prochaines étapes

Trois ajouts à diriger soi-même avec Claude Code, du plus simple au plus exigeant. Chacun suit la même boucle : décrire le résultat voulu, faire écrire le test d'abord, le voir échouer, faire programmer, relire, lancer `npm run verifier`.

## 1. Rapport « Liste des fournisseurs » (débutant)

- **But :** rendre actif l'élément 30.30.306 du menu.
- **Où :** `moteur/rapports.ts`, `moteur/menus.ts`.
- **Modèle à suivre :** `listeClients`, déjà en place.
- **Fini quand :** le rapport liste code, nom, ville et statut, et un test vérifie que le nombre de lignes égale le nombre de fournisseurs.

## 2. Panne « Lenteur » (intermédiaire)

- **But :** ajouter une sixième panne où le serveur répond en 6 secondes, et une catégorie de tri correspondante.
- **Où :** `moteur/ia/pannes.ts`, `serveur/app.ts`, `tests/e2e/aides/preuves.ts`, `moteur/ia/triage.ts`.
- **Question à trancher :** quelle preuve distingue une application lente d'un bouton disparu ?

## 3. Conciliation bancaire (avancé)

- **But :** comparer un relevé bancaire CSV aux transactions du compte 111100.
- **Où :** nouveau module dans `moteur/`, nouvelle page.
- **À appliquer :** le code apparie les montants exacts ; l'IA ne propose que pour les cas ambigus ; l'humain approuve.
