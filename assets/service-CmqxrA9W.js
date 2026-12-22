import{B as e,C as t,H as n,L as r,S as i,W as a,X as o,c as s,ct as c,i as l,ot as u,u as d,v as f,z as p}from"./index-D3096dVf.js";var m={key:0},h={key:1},g=a({__name:`ProvenanceIA`,props:{reponse:{}},setup(i){let a={direct:`Réponse de l'IA, en direct`,enregistre:`Réponse réelle de l'IA, enregistrée`,secours:`Mode secours, aucune IA appelée`};return(s,l)=>(o(),e(`p`,{class:u([`provenance`,i.reponse.mode])},[n(t,{nom:i.reponse.mode===`secours`?`alerte`:`ia`,taille:18},null,8,[`nom`]),r(`b`,null,c(a[i.reponse.mode]),1),i.reponse.appel?(o(),e(`span`,m,c(i.reponse.appel.modele)+`, `+c(i.reponse.mode===`enregistre`?`le ${i.reponse.appel.date.slice(0,10)}, `:``)+c((i.reponse.appel.dureeMs/1e3).toFixed(1).replace(`.`,`,`))+` s, `+c(i.reponse.appel.jetonsEntree+i.reponse.appel.jetonsSortie)+` jetons`,1)):p(``,!0),i.reponse.raison?(o(),e(`span`,h,c(i.reponse.raison),1)):p(``,!0)],2))}}),_=e=>Math.abs(e).toString().split(``).sort().join(``);function v(e){if(e.conforme)return{resume:`Les deux environnements concordent : ${e.valeursVerifiees} valeurs et ${e.transactionsVerifiees} transactions vérifiées.`,causes:[],prochaineEtape:`Aucune action requise.`};let t=new Set(e.compensations.map(e=>e.compte)),n=[...new Map(e.transactions.toReversed().map(e=>[e.no,e])).values()].sort((e,t)=>e.no-t.no).map(e=>({transaction:e.no,compte:e.compte,explication:y(e,t.has(e.compte)),verification:e.genre===`absente_test`?`Vérifier si la transaction ${e.no} a été rejetée à la migration.`:e.genre===`absente_acceptation`?`Vérifier qui a créé la transaction ${e.no} dans Test.`:`Comparer la transaction ${e.no} à sa pièce justificative.`})),r=[`${[...new Set(e.colonnes.map(e=>e.compte))].length} compte(s) en écart dans le rapport, causés par ${new Set(e.transactions.map(e=>e.no)).size} transaction(s).`];return e.compensations.length&&r.push(`Attention : ${e.compensations.map(e=>`${e.compte} - ${e.nom}`).join(`, `)} affiche un total identique alors que ses transactions diffèrent.`),{resume:r.join(` `),causes:n,prochaineEtape:`Corriger les transactions listées dans Test, puis relancer la comparaison.`}}function y(e,t){if(e.genre===`absente_test`)return`« ${e.description} » (${f(Math.abs(e.acceptation))}) existe dans Acceptation mais pas dans Test.`;if(e.genre===`absente_acceptation`)return`« ${e.description} » (${f(Math.abs(e.test))}) existe dans Test mais pas dans Acceptation.`;let n=`« ${e.description} » vaut ${f(Math.abs(e.acceptation))} dans Acceptation et ${f(Math.abs(e.test))} dans Test.`;return t?`${n} L'écart est annulé par une autre transaction du même compte.`:function(e,t){return e!==t&&(e-t)%9==0&&_(e)===_(t)}(e.acceptation,e.test)?`${n} Mêmes chiffres dans un autre ordre : inversion de saisie probable.`:n}var b=[{id:`CAP-01`,pgm:`30.10.101`,titre:`Créer un fournisseur`,priorite:`P1`,preconditions:`Profil administrateur, environnement Acceptation.`,etapes:[`Ouvrir Comptes à payer, Fournisseurs`,`Ajouter un fournisseur avec un code unique et un nom`,`Enregistrer`,`Rechercher le fournisseur par son nom`],resultat:`La fenêtre se ferme sans avertissement et le fournisseur apparaît dans la grille.`},{id:`CAP-02`,pgm:`30.10.101`,titre:`Refuser un numéro de TPS invalide`,priorite:`P2`,preconditions:`Profil administrateur.`,etapes:[`Ouvrir Comptes à payer, Fournisseurs`,`Ajouter un fournisseur avec code et nom`,`Saisir « 123 » comme numéro de TPS`,`Enregistrer`],resultat:`L'avertissement 9030 s'affiche et le fournisseur n'est pas créé.`},{id:`GL-01`,pgm:`10.20.201`,titre:`Refuser une transaction non balancée`,priorite:`P1`,preconditions:`Période courante ouverte.`,etapes:[`Ouvrir Grand Livre, Transactions au GL`,`Ajouter une transaction avec un débit de 100,00 et un crédit de 90,00`,`Enregistrer`],resultat:`L'avertissement 9007 indique un solde de 10,00.`},{id:`CAR-01`,pgm:`20.10.101`,titre:`Détruire un client sans transaction`,priorite:`P2`,preconditions:`Profil administrateur.`,etapes:[`Ouvrir Comptes à recevoir, Clients`,`Ajouter un client avec un code unique`,`Le rechercher et le sélectionner`,`Cliquer sur Détruire et confirmer`],resultat:`Le client disparaît de la grille, même avec le statut « Tous ».`}],x=`import { codeUnique, expect, test } from '../aides/index.ts';

`,S={"CAP-01":{code:`${x}test('CAP-01 Créer un fournisseur', async ({ logik }) => {
  const code = codeUnique('F');
  const nom = \`Fournisseur \${code}\`;

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', nom);
  await fiche.enregistrer();

  await logik.rechercher('Nom', nom);
  await expect(logik.ligne(code)).toBeVisible();
  await expect(logik.compteur).toHaveText('1 élément(s) trouvé(s)');
});
`,hypotheses:[`Les autres champs obligatoires gardent leur valeur par défaut.`],couverture:[{etape:`Enregistrer`,assertion:`fiche.enregistrer() attend la fermeture de la fenêtre`},{etape:`Rechercher le fournisseur par son nom`,assertion:`La ligne est visible et le compteur affiche 1 élément`}]},"CAP-02":{code:`${x}test('CAP-02 Refuser un numéro de TPS invalide', async ({ logik }) => {
  const code = codeUnique('F');

  await logik.ouvrirEcran('Comptes à payer', 'Fournisseurs');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('# Fourn. :', code);
  await fiche.remplir('Nom :', \`Essai TPS \${code}\`);
  await fiche.remplir('TPS :', '123');
  expect(await fiche.enregistrerAvecAvertissement()).toContain('(9030)');
  await fiche.abandonner();

  await logik.rechercher('Nom', code);
  await expect(logik.ligne(code)).toHaveCount(0);
});
`,hypotheses:[`L'absence du fournisseur est vérifiée dans la grille, pas seulement par le message.`],couverture:[{etape:`Enregistrer`,assertion:`L'avertissement contient le code 9030`},{etape:`Le fournisseur n'est pas créé`,assertion:`Aucune ligne ne porte le code`}]},"GL-01":{code:`${x}test('GL-01 Refuser une transaction non balancée', async ({ logik }) => {
  await logik.ouvrirEcran('Grand Livre', 'Transactions au GL');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('Description :', codeUnique('Essai'));
  await fiche.remplir('Compte ligne 1', '612000');
  await fiche.remplir('Débit ligne 1', '100,00');
  await fiche.remplir('Compte ligne 2', '111100');
  await fiche.remplir('Crédit ligne 2', '90,00');

  const message = await fiche.enregistrerAvecAvertissement();
  expect(message).toContain('(9007)');
  expect(message).toContain('10,00');
  await fiche.abandonner();
});
`,hypotheses:[`La période courante est ouverte dans les données de départ.`],couverture:[{etape:`Enregistrer`,assertion:`L'avertissement contient le code 9007 et le solde 10,00`}]},"CAR-01":{code:`${x}test('CAR-01 Détruire un client sans transaction', async ({ logik }) => {
  const code = codeUnique('C');

  await logik.ouvrirEcran('Comptes à recevoir', 'Clients');
  const fiche = await logik.nouvelleFiche();
  await fiche.remplir('No client :', code);
  await fiche.remplir('Nom :', \`Client \${code}\`);
  await fiche.enregistrer();

  await logik.rechercher('Nom', code);
  await logik.detruire(code);
  await logik.choisirStatut('Tous');
  await expect(logik.ligne(code)).toHaveCount(0);
});
`,hypotheses:[`Un client neuf ne possède aucune transaction.`],couverture:[{etape:`Cliquer sur Détruire et confirmer`,assertion:`La ligne est absente avec le statut « Tous »`}]}},C=/^import\s*\{[^}]*\}\s*from\s*'\.\.\/aides\/index\.ts';?$/,w=[[/\brequire\s*\(/,`require()`],[/\bimport\s*\(/,`import()`],[/\bprocess\b/,`process`],[/\bglobalThis\b/,`globalThis`],[/\beval\s*\(/,`eval()`],[/\bFunction\s*\(/,`Function()`],[/\bfetch\s*\(/,`fetch()`],[/\bconstructor\b/,`constructor`],[/\bimport\.meta\b/,`import.meta`]];function T(e){let t=e.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g,`''`),n=e.split(`
`).filter(e=>/^\s*import\b/.test(e)&&!/^\s*import\s*\(/.test(e)),r=n.filter(e=>!C.test(e.trim())),i=w.filter(([e])=>e.test(t)).map(([,e])=>e),a=(t.match(/\bexpect\s*\(/g)??[]).length,o=/waitForTimeout|setTimeout/.test(t),s=(t.match(/\btest\s*\(/g)??[]).length;return[{nom:`Imports`,ok:n.length>0&&r.length===0,detail:r.length?`Refusé : ${r.join(` `)}`:`Seules les aides du projet sont importées`},{nom:`Appels interdits`,ok:i.length===0,detail:i.length?`Refusé : ${i.join(`, `)}`:`Aucun accès au système ni au réseau`},{nom:`Assertions`,ok:a>0,detail:`${a} assertion(s) : un test sans assertion est vert pour rien`},{nom:`Attentes fixes`,ok:!o,detail:o?`Une pause fixe rend le test lent et instable`:`Aucune pause fixe`},{nom:`Un seul test`,ok:s===1,detail:`${s} test(s) déclaré(s)`}]}var E=`L'édition web n'appelle aucune IA : une clé d'accès ne doit jamais se trouver dans un site public.`,D=e=>({mode:`secours`,donnees:e,raison:E}),O={async saisie(e){let t=d(e,l.value.aujourdhui);if(!t)throw new i(9080,`Le mode secours ne connaît que les trois exemples fournis. L'édition locale, avec une clé, lit n'importe quelle facture.`);return D(t)},async ecarts(e,t,n){return D(v(n))},async triage(e){return D(e.regles)},async generer(e){return D(S[e])}},k={async rapports(){let e=await fetch(`./rapports/index.json`);return e.ok?await e.json():[]},capture:e=>`./rapports/${e}`,lancer:(e,t)=>s(`qa/lancer`,{panne:e,cible:t}),etat:()=>s(`qa/etat`)};export{g as a,T as i,k as n,b as r,O as t};