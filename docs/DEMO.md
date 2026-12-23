# Scénarios de démonstration

Deux publics, deux scénarios. Pour l'équipe QA : le premier. Pour toute la compagnie : le second. Et un troisième, court, qui marche sur n'importe quel poste avec le seul site web.

# Sur le site web, l'IA en direct (5 minutes)

Rien à installer : https://logik-ia.ec091334.workers.dev/. L'essayer une fois le matin même ; si le quota du jour est épuisé, l'écran le dit.

**1. Le défaut caché (2 min), le moment fort.** Logik IA, Testeur IA. Demander à quelqu'un dans la salle de choisir le défaut, sur la fiche qui le touche : CAP-03 pour la TVQ, CAP-04 pour le total, CAP-05 pour l'approbation, GL-06 pour la période. Lancer.
> « L'IA ne sait pas qu'il y a un défaut. Le code le sait. Regardez le journal : c'est ce que Logik a vraiment répondu. »

**2. La photo (1 min).** Saisie assistée, « Essayer avec une photo d'exemple », puis Analyser. Sur un téléphone, photographier une facture inventée et imprimée.
> « L'IA lit. Le code refait les taxes. Je décide. »

**3. La banque (2 min).** Grand Livre, Conciliation bancaire : charger, importer, demander à l'IA. Régler les quatre lignes, conclure.
> « Le code a trouvé dix lignes sur quatorze, sans IA. L'IA n'a vu que le reste. »

À ne pas faire : y mettre une vraie facture ou un vrai relevé. Le site est public.

# Équipe QA (10 minutes)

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

**4. La fausse régression (3 min), le moment fort.** Centre QA, panne « Session expirée », Lancer la suite. Compter environ 45 secondes, selon le poste : expliquer pendant ce temps que la suite tourne sur une copie isolée.
> « Quinze échecs. On pourrait chercher longtemps un bogue. Il n'y a qu'une cause, et ce n'est pas l'application. »

Enchaîner avec « Taux de TVQ erroné », déjà exécuté.
> « Ici, c'est une vraie régression, et le tri ne la confond pas. »

**5. Le tour de roue (1 min).** Verser l'exécution sans panne : les fiches automatisées se cochent, l'avis se calcule.
> « La machine répète. Nous, on juge. »

**6. La méthode (1 min).** Comment Logik a été construit. S'il reste du temps : Générateur, CAP-01.

# Toute la compagnie (12 minutes)

Un seul fil : un problème de client traverse la compagnie.

**1. Direction (2 min).** Accueil, puis Questions à Logik, « Qui nous doit de l'argent, et depuis quand ? ». Ouvrir le tableau sous la réponse.
> « La réponse vient avec sa preuve. »

**2. Soutien (3 min).** Billets de soutien, B-2041, Analyser. Ouvrir ensuite Fin de période : la cause est là, en rouge.
> « Le client dit qu'il a tout payé. Il a raison : la facture attend une approbation. »

**3. Comptabilité (2 min).** Approbation des factures : approuver les deux, revenir à Fin de période, tout ce qui bloquait est réglé. Ne pas fermer la période.

**4. Du soutien à la QA (2 min).** Billet B-2043, Analyser, Transmettre à la QA. Tour de roue : la fiche SOU-01 y est.
> « Personne n'a rien retapé. »

**5. QA et développement (2 min).** Centre QA, « Session expirée », puis « Taux de TVQ erroné ».
> « L'un est un faux problème, l'autre un vrai. L'outil les distingue. »

**6. Conclusion (1 min).** Comment Logik a été construit, puis inviter chacun à suivre la visite de son métier sur l'accueil.

## Si quelque chose tourne mal

| Problème | Solution |
|---|---|
| Pas de réseau | Continuer : l'écran indiquera « enregistrée » ou « mode secours » |
| Le poste refuse Node | Ouvrir l'édition web, qui montre les exécutions enregistrées |
| Une fiche ne s'ouvre pas | Fenêtre bloquée : Logik l'affiche alors dans la page |
| Données étranges | Réinitialiser les données |

## Questions probables

**L'IA peut-elle voir des données auxquelles je n'ai pas droit ?** Non. Elle lit avec la session de la personne qui pose la question. Se connecter avec Alex Commis et demander le coût de la paie : l'accès est refusé.

**Est-ce que l'IA peut inscrire une facture toute seule ?** Non. Elle remplit un brouillon. L'enregistrement est un geste humain et passe par les mêmes règles.

**Et si elle se trompe ?** Les taxes et le total sont recalculés, les montants doivent exister dans le texte, et le compte doit être permis. Un mauvais compte de dépense, lui, peut passer : c'est pourquoi quelqu'un relit.

**Le tri marche-t-il sur une vraie application ?** Les règles s'appuient sur ce que Logik affiche. Ailleurs, il faudrait les adapter, mais la méthode reste la même : recueillir l'état de la page au moment de l'échec, avant d'accuser le sélecteur.

**Le testeur IA remplace-t-il les testeurs ?** Non. Il répète des fiches dont le résultat est écrit d'avance, et il se trompe parfois : c'est pourquoi le journal reste visible et que quelqu'un relit. Il ne voit pas l'écran, seulement les règles.

**Combien ça coûte ?** Sur le site, rien : le plan gratuit refuse les appels au-delà du quota du jour. Ailleurs, le journal des appels IA affiche le coût estimé de chaque appel.

**As-tu tout écrit toi-même ?** Non, et c'est le sujet. Voir la page « Comment Logik a été construit ».
