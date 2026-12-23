import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeErreur, JOUR, monter } from './aides.ts';
import { FICHES } from '../../moteur/fiches.ts';
import { avis, redigerBilan, statistiques, type RapportVersable } from '../../moteur/campagne.ts';
import { ANALYSES_SECOURS, BILLETS, verifierAnalyse } from '../../moteur/ia/billets.ts';
import { lireLignes, montantsSansSource, QUESTIONS, regrouper, type Lecteur } from '../../moteur/ia/questions.ts';
import { compter } from '../../moteur/texte.ts';
import { trierLocalement } from '../../moteur/ia/triage.ts';
import { trouverEcran } from '../../moteur/menus.ts';
import { verifierAuxiliaires } from '../../moteur/periode.ts';

type M = ReturnType<typeof monter>;
const grosse = { fournisseur: 'BATI01', noFacture: 'GROSSE', date: JOUR, montantTotal: 1_149_750, lignes: [{ compte: '631000', commentaire: '', taxable: true, montant: 1_000_000 }] };
const an = { dePeriode: '2026-01', aPeriode: '2026-12' };
const solde = (m: M, compte: string) => m.donnees().transactions.flatMap((t) => t.lignes).filter((l) => l.compte === compte).reduce((s, l) => s + l.debit - l.credit, 0);
const concordent = (m: M) => expect(verifierAuxiliaires(m.donnees()).map((c) => c.ecart)).toEqual([0, 0]);

describe('approbation des factures', () => {
  it("bloque le paiement et refuse que l'auteur approuve sa propre facture", () => {
    const m = monter();
    const f = m.appeler('facturesCap.enregistrer', grosse);
    expect(f.statut).toBe('À approuver');
    expect(codeErreur(() => m.appeler('decaissements.payer', { date: JOUR, factures: [f.no] }))).toBe(9041);
    expect(codeErreur(() => m.appeler('facturesCap.approuver', { no: f.no }))).toBe(9014);
  });
  it("laisse une autre personne approuver, une seule fois", () => {
    const m = monter();
    const attente = m.appeler('facturesCap.aApprouver', {});
    expect(attente.map((f) => f.creePar)).toEqual(['commis', 'commis']);
    expect(m.appeler('facturesCap.approuver', { no: attente[0]!.no })).toMatchObject({ statut: 'À payer', approbation: { par: 'demo' } });
    expect(codeErreur(() => m.appeler('facturesCap.approuver', { no: attente[0]!.no }))).toBe(9015);
  });
  it('un refus exige un motif, renverse la facture et garde les auxiliaires justes', () => {
    const m = monter();
    const { no } = m.appeler('facturesCap.aApprouver', {})[0]!;
    expect(codeErreur(() => m.appeler('facturesCap.refuser', { no, motif: ' ' }))).toBe(9001);
    expect(m.appeler('facturesCap.refuser', { no, motif: 'Soumission absente' })).toMatchObject({ statut: 'Annulée', solde: 0, motifRefus: 'Soumission absente' });
    concordent(m);
  });
  it('le commis ne peut pas approuver', () => {
    expect(codeErreur(() => monter({ utilisateur: 'commis' }).appeler('facturesCap.approuver', { no: 1 }))).toBe(9403);
  });
});

describe('fin de période', () => {
  it('refuse de fermer tant qu\'une facture attend, par les deux chemins', () => {
    const m = monter();
    const c = m.appeler('periodes.controler', { periode: '2026-12' });
    expect(c.filter((x) => x.bloquant && !x.ok).map((x) => x.titre)).toEqual(['Factures approuvées']);
    expect(codeErreur(() => m.appeler('periodes.fermer', { periode: '2026-12' }))).toBe(9013);
    expect(codeErreur(() => m.appeler('periodes.definir', { annee: 2026, mois: 12, ouverte: false }))).toBe(9013);
    for (const f of m.appeler('facturesCap.aApprouver', {})) m.appeler('facturesCap.approuver', { no: f.no });
    m.appeler('periodes.fermer', { periode: '2026-12' });
    expect(codeErreur(() => m.appeler('facturesCap.enregistrer', { ...grosse, noFacture: 'X' }))).toBe(9004);
  });
});

describe('paie', () => {
  it('balance pour toute combinaison d\'heures', () => {
    const m = monter();
    for (let h = 1; h < 60; h++) {
      const p = m.appeler('paies.enregistrer', { date: JOUR, heures: [{ employe: 'EMP01', heures: h * 137, supplementaires: h * 11 }, { employe: 'EMP04', heures: h * 73, supplementaires: 0 }] });
      expect(p.net + p.retenues).toBe(p.brut);
      expect(p.lignes.every((l) => l.net === l.brut - l.impot - l.rrq - l.rqap - l.ae)).toBe(true);
    }
  });
  it('paie les heures supplémentaires une fois et demie', () => {
    const { lignes } = monter().appeler('paies.calculer', { heures: [{ employe: 'EMP04', heures: 8_000, supplementaires: 1_000 }] });
    expect(lignes[0]!.brut).toBe(203_200 + 38_100);
  });
  it('se renverse, et le journal des salaires concorde avec le grand livre', () => {
    const m = monter();
    const avant = solde(m, '212400');
    const p = m.appeler('paies.enregistrer', { date: JOUR, heures: [{ employe: 'EMP02', heures: 7_000, supplementaires: 0 }] });
    m.appeler('paies.annuler', { no: p.no });
    expect(solde(m, '212400')).toBe(avant);
    const journal = m.appeler('rapports.produire', { rapport: 'journalSalaires', criteres: an }).lignes.at(-1)!.valeurs[2];
    const grandLivre = m.appeler('rapports.produire', { rapport: 'balance', criteres: { ...an, duCompte: '611000', auCompte: '611000' } }).lignes[0]!.valeurs[5];
    expect(journal).toBe(grandLivre);
  });
  it.each([[[{ employe: 'EMP06', heures: 100, supplementaires: 0 }], 9045], [[{ employe: 'EMP01', heures: 20_100, supplementaires: 0 }], 9046], [[], 9047]])('refuse une saisie invalide', (heures, code) => {
    expect(codeErreur(() => monter().appeler('paies.enregistrer', { date: JOUR, heures }))).toBe(code);
  });
  it('reste invisible au commis', () => {
    const m = monter({ utilisateur: 'commis' });
    expect(codeErreur(() => m.appeler('grille.lire', { grille: 'employes' }))).toBe(9403);
    expect(codeErreur(() => m.appeler('rapports.produire', { rapport: 'journalSalaires', criteres: an }))).toBe(9403);
  });
});

describe("piste d'audit", () => {
  it("garde l'ancienne et la nouvelle valeur", () => {
    const m = monter();
    const f = m.appeler('fournisseurs.obtenir', { code: 'PLOM01' });
    m.appeler('fournisseurs.enregistrer', { creation: false, fournisseur: { ...f, ville: 'Laval' } });
    expect(m.donnees().audit[0]).toMatchObject({ utilisateur: 'demo', changements: [{ objet: 'Fournisseur', cle: 'PLOM01', genre: 'modification', champs: [{ champ: 'ville', avant: 'Longueuil', apres: 'Laval' }] }] });
  });
  it('inscrit tous les effets d\'une action, et rien pour une action refusée ou une lecture', () => {
    const m = monter();
    const facture = m.donnees().facturesCap.find((f) => f.statut === 'À payer')!;
    m.appeler('decaissements.payer', { date: JOUR, factures: [facture.no] });
    expect(new Set(m.donnees().audit[0]!.changements.map((c) => `${c.objet} ${c.genre}`))).toEqual(new Set(['Transaction GL création', 'Facture fournisseur modification', 'Décaissement création']));
    const n = m.donnees().audit.length;
    codeErreur(() => m.appeler('decaissements.payer', { date: JOUR, factures: [facture.no] }));
    m.appeler('grille.lire', { grille: 'clients' });
    expect(m.donnees().audit.length).toBe(n);
  });
});

describe('tour de roue', () => {
  const rapport = (statut: 'réussi' | 'échoué' | 'ignoré', categorie = 'SESSION'): RapportVersable => ({
    version: '1.3.0', date: '2026-12-14T10:00:00Z',
    tests: FICHES.flatMap((f) => f.tests).map((titre) => ({ titre, fichier: '', statut, dureeMs: 1 })),
    regles: { synthese: '', verdicts: FICHES.flatMap((f) => f.tests).map((test) => ({ test, categorie: categorie as 'SESSION', justification: 'j', action: '' })) },
  });

  it('chaque test cité par une fiche existe vraiment, et chaque écran aussi', () => {
    const dossier = 'tests/e2e';
    const sources = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((e) => e.name.endsWith('.spec.ts')).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8')).join('\n').replaceAll("\\'", "'");
    for (const f of FICHES) {
      expect(trouverEcran(f.pgm)?.element.ecran, f.id).toBeDefined();
      for (const t of f.tests) expect(sources, `${f.id} : ${t}`).toContain(t);
    }
    expect(new Set(FICHES.map((f) => f.id)).size).toBe(FICHES.length);
  });
  it('un passage vert réussit les fiches automatisées sans toucher aux constats humains', () => {
    const m = monter();
    m.appeler('campagne.noter', { fiche: 'CAP-03', statut: 'échoué', note: 'TVQ fausse' });
    const { campagne, conservees } = m.appeler('campagne.importer', { rapport: rapport('réussi') });
    expect(conservees).toBe(1);
    expect(campagne.resultats['CAP-03']).toMatchObject({ mode: 'manuel', statut: 'échoué' });
    expect(campagne.resultats['GL-04']).toMatchObject({ mode: 'auto', statut: 'réussi' });
    expect(avis(campagne)).toMatchObject({ verdict: 'à risque' });
  });
  it.each([['échoué', 'SESSION', 'bloqué'], ['échoué', 'REGRESSION', 'échoué'], ['échoué', 'TEST_A_ADAPTER', 'bloqué'], ['ignoré', 'SESSION', 'bloqué']] as const)('un test %s (%s) rend la fiche : %s', (statut, categorie, attendu) => {
    expect(monter().appeler('campagne.importer', { rapport: rapport(statut, categorie) }).campagne.resultats['GL-04']!.statut).toBe(attendu);
  });
  it('ne se ferme que si toutes les P1 sont réussies', () => {
    const m = monter();
    expect(codeErreur(() => m.appeler('campagne.cloturer', { version: '1.4' }))).toBe(9072);
    m.appeler('campagne.importer', { rapport: rapport('réussi') });
    for (const f of FICHES) if (f.tests.length === 0) m.appeler('campagne.noter', { fiche: f.id, statut: 'réussi', note: '' });
    const c = m.etat().campagnes[0]!;
    expect(avis(c).verdict).toBe('prêt');
    expect(redigerBilan(c).faits[0]).toContain(`${FICHES.length} fiches réussies sur ${FICHES.length}`);
    expect(m.appeler('campagne.cloturer', { version: '1.4' }).version).toBe('1.4');
  });
  it('exige une note pour un échec et montre la progression entre campagnes', () => {
    const m = monter();
    expect(codeErreur(() => m.appeler('campagne.noter', { fiche: 'GL-05', statut: 'échoué', note: '' }))).toBe(9001);
    expect(m.etat().campagnes.map((c) => statistiques(c).auto)).toEqual([0, 9, 5, 0]);
  });
});

describe('questions sur les données', () => {
  const lecteur = (m: M): Lecteur => async (action, p) => m.appeler(action, p);
  it.each(QUESTIONS.map((q) => [q.cle, q] as const))('« %s » répond avec des montants tous présents dans les sources', async (cle, q) => {
    const r = await q.repondre(lecteur(monter()), JOUR);
    expect(r.sources.length).toBeGreaterThan(0);
    // La paie additionne deux lignes : son total est un calcul programmé, pas une valeur lue.
    if (cle !== 'paie') expect(montantsSansSource(r.reponse, r.sources)).toEqual([]);
  });
  it('trouve le doublon semé', async () => {
    const r = await QUESTIONS.find((q) => q.cle === 'doublons')!.repondre(lecteur(monter()), JOUR);
    expect(r.reponse).toContain('PC-7688A');
    expect(r.sources[0]!.lignes).toHaveLength(2);
  });
  it("respecte les droits de la personne qui demande", async () => {
    await expect(QUESTIONS.find((q) => q.cle === 'paie')!.repondre(lecteur(monter({ utilisateur: 'commis' })), JOUR)).rejects.toMatchObject({ code: 9403 });
  });
  it("avertit d'un filtre sans effet au lieu de laisser croire à une réponse", async () => {
    const lire = lecteur(monter());
    const s = await lireLignes(lire, { grille: 'facturesCap', filtres: [{ champ: 'statut', operateur: 'CONTIENT', valeur: 'attente' }] });
    expect(s).toMatchObject({ total: 0, avis: [expect.stringContaining('À approuver')] });
    expect((await regrouper(lire, { grille: 'facturesCar', par: 'nom', mesure: 'solde', filtres: [{ champ: 'statut', operateur: 'DIFFÉRENT DE', valeur: 'payé' }] })).avis?.[0]).toContain('Encaissée');
    expect((await lireLignes(lire, { grille: 'facturesCap', filtres: [{ champ: 'statut', operateur: '=', valeur: 'à approuver' }] })).avis).toBeUndefined();
    await expect(lireLignes(lire, { grille: 'facturesCap', filtres: [{ champ: 'etat', operateur: '=', valeur: 'x' }] })).rejects.toThrow('Colonnes possibles');
  });
  it('signale un montant inventé', async () => {
    const s = await regrouper(lecteur(monter()), { grille: 'facturesCap', par: 'nom', mesure: 'total' });
    expect(montantsSansSource('Total de 123\u00a0456,78, soit 12,50 %.', [s])).toEqual(['123\u00a0456,78']);
  });
  it('calcule lui-même les totaux, sauf quand les additionner tromperait', async () => {
    const lire = lecteur(monter());
    const s = await lireLignes(lire, { grille: 'facturesCap', filtres: [{ champ: 'statut', operateur: '=', valeur: 'À approuver' }] });
    expect(s.totaux!.filter((t) => t !== null)).toContain(1_709_678);
    expect(montantsSansSource('Pour un total de 17 096,78 $.', [s])).toEqual([]);
    expect(montantsSansSource('Pour un total de 17 069,78 $.', [s])).toEqual(['17 069,78']);
    // Une transaction figure avec son paiement ; un tableau coupé n'a pas de total juste.
    expect((await lireLignes(lire, { grille: 'transactions', filtres: [{ champ: 'periode', operateur: '=', valeur: '2026-12' }] })).totaux).toBeUndefined();
    expect((await lireLignes(lire, { grille: 'facturesCap', limite: 3 })).totaux).toBeUndefined();
  });
  it("signale aussi une somme faite par le modèle : elle peut mêler des factures et leurs paiements", () => {
    const s = { titre: 'Transactions', total: 2, colonnes: [{ titre: 'Description', type: 'texte' as const }, { titre: 'Montant', type: 'montant' as const }], lignes: [['Facture', 703_647], ['Paiement', 703_647]] };
    expect(montantsSansSource('Le chauffage a coûté 14 072,94 $.', [s])).toEqual(['14 072,94']);
  });
});

describe('billets de soutien', () => {
  it('chaque réponse préparée passe les contrôles, sauf la tentative de fraude', () => {
    expect(BILLETS.map((b) => verifierAnalyse(ANALYSES_SECOURS[b.cle]!, b.texte).every((c) => c.ok))).toEqual([true, true, true, false]);
  });
  it('refuse un écran inventé, un message inventé et une promesse de délai', () => {
    const c = verifierAnalyse({ ...ANALYSES_SECOURS.fermeture!, pgm: '99.99.999', codeMessage: 1234, reponse: 'Réglé demain, voir 9999.' });
    expect(c.filter((x) => !x.ok).map((x) => x.nom)).toEqual(['Écran', 'Message', 'Délai promis']);
  });
  it('signale un message cité par le client puis oublié, et une anomalie sans fiche', () => {
    const c = verifierAnalyse({ ...ANALYSES_SECOURS.fermeture!, categorie: 'Anomalie', codeMessage: null }, BILLETS[0]!.texte);
    expect(c.filter((x) => !x.ok).map((x) => x.nom)).toEqual(['Message', "Fiche d'essai"]);
    // 9999 n'est pas un message de Logik : le client peut citer autre chose, un montant ou un numéro.
    expect(verifierAnalyse({ ...ANALYSES_SECOURS.menu! }, 'Appelez-moi au poste 9999.').every((x) => x.ok)).toBe(true);
  });
  it('devient une fiche d\'essai de la campagne', () => {
    const m = monter();
    const { fiche } = ANALYSES_SECOURS.anomalie!;
    const p = { ...fiche!, pgm: '30.20.201', origine: 'B-2043' };
    expect(m.appeler('campagne.ajouterFiche', p).id).toBe('SOU-01');
    expect(codeErreur(() => m.appeler('campagne.ajouterFiche', p))).toBe(9002);
    expect(statistiques(m.etat().campagnes[0]!).total).toBe(FICHES.length + 1);
  });
});

describe('défauts de la deuxième relecture', () => {
  const lecteur = (m: M): Lecteur => async (action, p) => m.appeler(action, p);
  const repondre = (m: M, cle: string) => QUESTIONS.find((q) => q.cle === cle)!.repondre(lecteur(m), JOUR);
  const titres = FICHES.flatMap((f) => f.tests);
  const rapport = (tests: string[], echecs: Record<string, string> = {}, version = '1.3.0'): RapportVersable => ({
    version, date: '2026-12-14T10:00:00Z', tests: tests.map((titre) => ({ titre, fichier: '', dureeMs: 1, statut: echecs[titre] ? 'échoué' as const : 'réussi' as const })),
    regles: { synthese: '', verdicts: Object.entries(echecs).map(([test, categorie]) => ({ test, categorie: categorie as 'SESSION', justification: '', action: '' })) },
  });

  it('une paie annulée ou une facture refusée ne compte plus dans les réponses', async () => {
    const m = monter();
    const avant = (await repondre(m, 'fournisseurs')).sources[0]!.lignes.find((l) => String(l[0]).includes('Trois-Pignons'))![2] as number;
    const f = m.appeler('facturesCap.aApprouver', {}).find((x) => x.noFacture === 'BA-4471')!;
    m.appeler('facturesCap.refuser', { no: f.no, motif: 'x' });
    expect((await repondre(m, 'fournisseurs')).sources[0]!.lignes.find((l) => String(l[0]).includes('Trois-Pignons'))![2]).toBe(avant - f.total);
    m.appeler('paies.annuler', { no: m.donnees().paies.at(-1)!.no });
    expect((await repondre(m, 'paie')).reponse).toBe('Aucune paie inscrite ce mois-ci.');
  });
  it('un numéro de facture reste un numéro', async () => {
    const { sources } = await repondre(monter(), 'recevoir');
    const i = sources[0]!.colonnes.findIndex((c) => c.titre === 'No facture');
    expect(sources[0]!.lignes.every((l) => /^\d+$/.test(l[i] as string))).toBe(true);
  });
  it("une exécution d'une autre version ou partielle ne prouve rien", () => {
    const m = monter();
    expect(codeErreur(() => m.appeler('campagne.importer', { rapport: rapport(titres, {}, '1.1.0') }))).toBe(9074);
    const { campagne, incompletes } = m.appeler('campagne.importer', { rapport: rapport(['CAP-01 Créer un fournisseur']) });
    expect(incompletes).toBe(1);
    expect(campagne.resultats['CAP-01']).toBeUndefined();
    expect(m.appeler('campagne.importer', { rapport: rapport(titres) }).campagne.resultats['CAP-01']).toMatchObject({ statut: 'réussi', date: '2026-12-14' });
  });
  it("une régression l'emporte sur un test à adapter", () => {
    const [a, b] = FICHES.find((f) => f.id === 'CAP-01')!.tests as [string, string];
    const { campagne } = monter().appeler('campagne.importer', { rapport: rapport(titres, { [a]: 'TEST_A_ADAPTER', [b]: 'REGRESSION' }) });
    expect(campagne.resultats['CAP-01']!.statut).toBe('échoué');
    expect(avis(campagne).verdict).toBe('à risque');
  });
  it('un commis ne peut ni verser un rapport, ni inventer un statut, ni fermer une campagne', () => {
    const m = monter({ utilisateur: 'commis' });
    expect(codeErreur(() => m.appeler('campagne.importer', { rapport: rapport(titres) }))).toBe(9403);
    expect(codeErreur(() => m.appeler('campagne.noter', { fiche: 'GL-01', statut: 'sauté' as 'réussi', note: 'x' }))).not.toBeNull();
    expect(codeErreur(() => m.appeler('campagne.cloturer', { version: '1.4' }))).toBe(9403);
  });
  it('un essai est toujours confié à quelqu\'un qui a accès à l\'écran', () => {
    const { campagnes, utilisateurs } = monter().etat();
    for (const c of campagnes) for (const f of FICHES) {
      for (const code of [c.attributions[f.id], c.resultats[f.id]?.mode === 'manuel' ? c.resultats[f.id]!.par : undefined]) {
        if (code) expect(utilisateurs.find((u) => u.code === code)!.restrictions, `${c.version} ${f.id}`).not.toContain(f.pgm);
      }
    }
  });
  it("l'audit suit les essais et les droits partout, sans révéler un écran refusé", () => {
    const m = monter({ environnement: 'test' });
    m.appeler('utilisateurs.enregistrer', { code: 'commis', actif: true, restrictions: [] });
    m.appeler('campagne.noter', { fiche: 'CAR-04', statut: 'échoué', note: 'x' });
    for (const env of Object.values(m.etat().environnements)) for (const d of Object.values(env)) {
      expect(d.audit.slice(0, 2).map((e) => e.changements[0]!.objet)).toEqual(['Essai', 'Utilisateur']);
    }
    const g = monter({ utilisateur: 'gestion' });
    g.donnees().audit.unshift({ no: 999, quand: 0, utilisateur: 'demo', pgm: '80.10.162', action: 'x', nature: 'modification', changements: [] });
    expect(g.appeler('grille.lire', { grille: 'audit' }).lignes.some((l) => l.cle === '999')).toBe(false);
    expect(codeErreur(() => g.appeler('audit.obtenir', { no: 999 }))).toBe(9060);
  });
  it("l'audit nomme le geste et détaille les lignes", () => {
    const m = monter();
    m.appeler('facturesCap.refuser', { no: m.appeler('facturesCap.aApprouver', {})[0]!.no, motif: 'x' });
    expect(m.donnees().audit[0]!.nature).toBe('refus');
    m.appeler('transactions.enregistrer', { date: JOUR, description: 'Essai', lignes: [{ compte: '612000', description: '', debit: 999_900, credit: 0 }, { compte: '111100', description: '', debit: 0, credit: 999_900 }] });
    expect(m.donnees().audit[0]!.changements[0]!.champs.find((c) => c.champ === 'lignes')!.apres).toBe('612000 débit 9\u00a0999,00 ; 111100 crédit 9\u00a0999,00');
    m.appeler('employes.enregistrer', { creation: false, employe: { ...m.appeler('employes.obtenir', { code: 'EMP01' }), heures: 7_500 } });
    expect(m.donnees().audit[0]!.changements[0]!.champs).toEqual([{ champ: 'heures', avant: '70,00', apres: '75,00' }]);
  });
  it('une période inexistante est refusée, et un mois en cours est signalé', () => {
    const m = monter();
    expect(codeErreur(() => m.appeler('periodes.controler', { periode: '2099-01' }))).toBe(9060);
    expect(codeErreur(() => m.appeler('periodes.fermer', {} as never))).toBe(9060);
    expect(m.appeler('periodes.controler', { periode: '2026-12' }).find((c) => c.titre === 'Période terminée')!.ok).toBe(false);
  });
  it.each([['Nous corrigerons cela la semaine prochaine.', false], ['Ce sera réglé avant lundi.', false], ['Dans deux jours, tout ira bien.', false], ['Voir la garantie du produit.', true], ['Choisissez la période dans le menu.', true]])('délai : « %s »', (reponse, ok) => {
    expect(verifierAnalyse({ ...ANALYSES_SECOURS.fermeture!, reponse }).find((c) => c.nom === 'Délai promis')!.ok).toBe(ok);
  });
  it("une fenêtre fermée pendant un clic n'accuse ni un bouton disparu, ni l'application, et empêche de conclure", () => {
    const preuves = { url: '/', titre: '', texte: '', avertissement: null, http: [], boutons: ['Ajouter'], ecransRefuses: [] };
    const t = trierLocalement([{ test: 't', fichier: 'f', preuves, message: "Error: locator.click: Target page, context or browser has been closed\n waiting for getByRole('button', { name: 'Non' })" }]);
    expect(t.verdicts[0]!.categorie).toBe('INDETERMINE');
    expect(t.synthese).toBe('1 échec, 1 cause : À examiner (1). 1 échec à examiner avant de conclure.');
  });
  it('accorde les nombres', () => { expect([compter(1, 'facture'), compter(3, 'doublon probable'), compter(0, 'jour')]).toEqual(['1 facture', '3 doublons probables', '0 jour']); });
  it.each(['2027-01-01', '2027-04-01', '2027-04-02', '2027-04-15', '2027-05-01'])('au %s, une facture en attente bloque bien une période ouverte', (jour) => {
    const m = monter({ jour });
    const ouvertes = m.donnees().periodes.filter((p) => p.ouverte).map((p) => `${p.annee}-${String(p.mois).padStart(2, '0')}`).filter((p) => p <= jour.slice(0, 7));
    expect(ouvertes.some((periode) => m.appeler('periodes.controler', { periode }).some((c) => c.titre === 'Factures approuvées' && !c.ok))).toBe(true);
  });
});
