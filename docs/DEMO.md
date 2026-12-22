# Scénario de démonstration (10 minutes)

## La veille

- [ ] `npm run verifier` : tout est vert
- [ ] `npm run demo`, puis Gestion de système, Réinitialiser les données
- [ ] Autoriser les fenêtres contextuelles pour `localhost`
- [ ] Si l'IA est en direct : dérouler le scénario une fois. Les réponses sont enregistrées et rejouées si le réseau tombe
- [ ] Lancer une fois chaque panne dans le Centre QA, pour garder des rapports prêts

## Le déroulement

**1. Le décor (1 min).** Accueil, Comptes à payer, Fournisseurs. Double-cliquer sur PLOM01.
> « C'est un prototype, avec des données inventées. Les éléments gris des menus ne sont pas programmés. »

**2. La saisie assistée (2 min).** Logik IA, Saisie assistée. Analyser la facture normale, l'ouvrir dans la fiche, enregistrer. Puis montrer « Total erroné » et « Texte piégé ».
> « L'IA propose, le code contrôle, je décide. »

**3. Le faux conforme (2 min).** Comparaison d'environnements, Comparer.
> « Le compte 614000 affiche le même total des deux côtés. Un comparateur de totaux dirait "conforme". Deux transactions sont pourtant fausses. »

Expliquer les écarts, montrer l'inversion 1 250 / 1 520.

**4. La fausse régression (3 min), le moment fort.** Centre QA, panne « Session expirée », Lancer la suite. Compter environ 25 secondes : expliquer pendant ce temps que la suite tourne sur une copie isolée.
> « Sept échecs. On pourrait chercher longtemps un bogue. Il n'y a qu'une cause, et ce n'est pas l'application. »

Enchaîner avec « Taux de TVQ erroné », déjà exécuté.
> « Ici, c'est une vraie régression, et le tri ne la confond pas. »

**5. Du papier au test (1 min).** Générateur, CAP-01, Générer, relire, approuver, exécuter.

**6. La méthode (1 min).** Comment Logik a été construit.

## Si quelque chose tourne mal

| Problème | Solution |
|---|---|
| Pas de réseau | Continuer : l'écran indiquera « enregistrée » ou « mode secours » |
| Le poste refuse Node | Ouvrir l'édition web, qui montre les exécutions enregistrées |
| Une fiche ne s'ouvre pas | Fenêtre bloquée : Logik l'affiche alors dans la page |
| Données étranges | Réinitialiser les données |

## Questions probables

**Est-ce que l'IA peut inscrire une facture toute seule ?** Non. Elle remplit un brouillon. L'enregistrement est un geste humain et passe par les mêmes règles.

**Et si elle se trompe ?** Les taxes et le total sont recalculés, les montants doivent exister dans le texte, et le compte doit être permis. Un mauvais compte de dépense, lui, peut passer : c'est pourquoi quelqu'un relit.

**Le tri marche-t-il sur une vraie application ?** Les règles s'appuient sur ce que Logik affiche. Ailleurs, il faudrait les adapter, mais la méthode reste la même : recueillir l'état de la page au moment de l'échec, avant d'accuser le sélecteur.

**Combien ça coûte ?** Le journal des appels IA affiche le coût estimé de chaque appel.

**As-tu tout écrit toi-même ?** Non, et c'est le sujet. Voir la page « Comment Logik a été construit ».
