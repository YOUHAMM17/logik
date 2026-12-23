import{n as e,r as t}from"./demandes-QDEAYbEP.js";import{t as n}from"./index-zoQnvPK6.js";var r=`import { expect, test as base, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { recueillirPreuves, type ReponseHttp } from './preuves.ts';

/** Code court et unique, pour que les tests puissent tourner en parallèle sans se gêner. */
export function codeUnique(prefixe: string): string {
  return \`\${prefixe}\${Date.now().toString(36).slice(-5)}\${Math.floor(Math.random() * 1296).toString(36)}\`.toUpperCase();
}

/** Une fiche ouverte dans sa propre fenêtre. */
export class Fiche {
  constructor(readonly page: Page) {}

  /** Remplit un champ repéré par son libellé exact, par exemple « Nom : ». */
  async remplir(libelle: string, valeur: string): Promise<void> {
    const champ = this.page.getByLabel(libelle, { exact: true });
    await champ.fill(valeur);
    await champ.press('Tab');
  }

  async choisir(libelle: string, option: string): Promise<void> {
    await this.page.getByLabel(libelle, { exact: true }).selectOption({ label: option });
  }

  /** Enregistre et vérifie que la fenêtre se ferme : c'est le signe que l'application a accepté. */
  async enregistrer(): Promise<void> {
    const fermeture = this.page.waitForEvent('close', { timeout: 4_000 });
    fermeture.catch(() => undefined);
    await this.cliquerPourFermer(this.page.getByRole('button', { name: 'Enregistrer', exact: true }));
    await fermeture;
  }

  /** Enregistre en s'attendant à un refus ; retourne le texte de l'avertissement, code compris. */
  async enregistrerAvecAvertissement(): Promise<string> {
    await this.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const boite = this.page.getByRole('alertdialog');
    await expect(boite).toContainText('AVERTISSEMENT');
    const texte = await boite.locator('.message').innerText();
    await boite.getByRole('button', { name: 'Ok' }).click();
    return texte;
  }

  /** Ferme la fiche sans conserver les modifications. */
  async abandonner(): Promise<void> {
    await this.page.getByRole('button', { name: 'Fermer', exact: true }).click();
    const fermeture = this.page.waitForEvent('close');
    await this.cliquerPourFermer(this.page.getByRole('alertdialog').getByRole('button', { name: 'Non' }));
    await fermeture;
  }

  /**
   * Un clic qui ferme sa propre fenêtre peut être signalé comme interrompu, alors qu'il a réussi.
   * On tolère cette seule erreur : l'événement « close », attendu ensuite, reste la preuve.
   */
  private async cliquerPourFermer(bouton: Locator): Promise<void> {
    await bouton.click().catch((e: Error) => { if (!e.message.includes('has been closed')) throw e; });
  }
}

/** Gestes courants dans Logik. Les tests décrivent l'intention ; les sélecteurs vivent ici. */
export class Logik {
  constructor(readonly page: Page, private readonly contexte: BrowserContext) {}

  /** « 12 élément(s) trouvé(s) » au bas de la grille. */
  get compteur(): Locator { return this.page.getByRole('status'); }

  async ouvrirModule(module: string): Promise<void> {
    if (this.page.url() === 'about:blank') await this.page.goto('./');
    await this.page.getByRole('navigation').getByRole('button', { name: module, exact: true }).click();
  }

  async ouvrirEcran(module: string, ecran: string): Promise<void> {
    await this.ouvrirModule(module);
    await this.page.getByRole('main').getByRole('button', { name: ecran, exact: true }).click();
    await expect(this.page.getByRole('heading', { name: ecran, level: 1 })).toBeVisible();
  }

  /** Filtre la grille : colonne « contient » valeur. */
  async rechercher(colonne: string, valeur: string): Promise<void> {
    await this.page.getByLabel('Champ du filtre').first().selectOption({ label: colonne });
    await this.page.getByLabel('Valeur du filtre').first().fill(valeur);
    await this.page.getByTitle('Rechercher', { exact: true }).click();
  }

  async choisirStatut(statut: 'Actif' | 'Inactif' | 'Tous'): Promise<void> {
    await this.page.getByRole('radio', { name: statut, exact: true }).check();
  }

  /** Ligne dont une cellule vaut exactement ce texte. */
  ligne(cellule: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('gridcell', { name: cellule, exact: true }) });
  }

  async nouvelleFiche(): Promise<Fiche> {
    return this.capturerFiche(() => this.page.getByTitle('Ajouter', { exact: true }).click());
  }

  async ouvrirFiche(cellule: string): Promise<Fiche> {
    return this.capturerFiche(() => this.ligne(cellule).dblclick());
  }

  /** Sélectionne la ligne, clique sur la corbeille et confirme la destruction. */
  async detruire(cellule: string): Promise<void> {
    await this.ligne(cellule).click();
    await this.page.getByTitle('Détruire', { exact: true }).click();
    await this.page.getByRole('alertdialog').getByRole('button', { name: 'Détruire', exact: true }).click();
    await expect(this.ligne(cellule)).toHaveCount(0);
  }

  /** Exécute un geste qui ouvre une fenêtre et retourne la fiche. L'attente commence avant le clic. */
  async capturerFiche(geste: () => Promise<void>): Promise<Fiche> {
    const fenetre = this.contexte.waitForEvent('page', { timeout: 6_000 });
    fenetre.catch(() => undefined);
    await geste();
    const page = await fenetre;
    await page.getByRole('button', { name: 'Fermer', exact: true }).waitFor();
    return new Fiche(page);
  }
}

export const test = base.extend<{ logik: Logik; preuves: void }>({
  /** Au moindre échec, recueille l'état réel de la page : c'est lui qui permet de trier la cause. */
  preuves: [async ({ context }, use, info) => {
    const reponses: ReponseHttp[] = [];
    context.on('response', (r) => { if (r.status() >= 400) reponses.push({ statut: r.status(), chemin: new URL(r.url()).pathname }); });
    await use();
    if (info.status !== info.expectedStatus) await recueillirPreuves(context, info, reponses);
  }, { auto: true }],
  logik: async ({ page, context }, use) => {
    // Aucun test n'appelle le vrai modèle : il répondrait différemment chaque fois et viderait l'allocation du jour.
    await context.route('**/relais.json', (r) => r.fulfill({ json: { url: '' } }));
    await page.goto('./');
    await use(new Logik(page, context));
  },
});

export { expect };
`,i=Object.assign({"../fiches/Fiche.vue":()=>n(()=>import(`./Fiche-DdSg1n6h.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheAudit.vue":()=>n(()=>import(`./FicheAudit-fBXvFnF7.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheBudget.vue":()=>n(()=>import(`./FicheBudget-BgiLCqN3.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheClient.vue":()=>n(()=>import(`./FicheClient-yWO2E9yq.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheCompte.vue":()=>n(()=>import(`./FicheCompte-DQae1VeS.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheDecaissement.vue":()=>n(()=>import(`./FicheDecaissement-DNCGs9nA.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheEmploye.vue":()=>n(()=>import(`./FicheEmploye-BH7eQeH1.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheEncaissement.vue":()=>n(()=>import(`./FicheEncaissement-9GBX-USr.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheFactureCap.vue":()=>n(()=>import(`./FicheFactureCap-jMgdryNa.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheFactureCar.vue":()=>n(()=>import(`./FicheFactureCar-BF8_in_F.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheFournisseur.vue":()=>n(()=>import(`./FicheFournisseur-C1JJhs1x.js`).then(e=>e.default),[],import.meta.url),"../fiches/FichePaie.vue":()=>n(()=>import(`./FichePaie-BF9bYKXQ.js`).then(e=>e.default),[],import.meta.url),"../fiches/FichePeriode.vue":()=>n(()=>import(`./FichePeriode-DE-7jZ1W.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheTransaction.vue":()=>n(()=>import(`./FicheTransaction-DHDrcjjD.js`).then(e=>e.default),[],import.meta.url),"../fiches/FicheUtilisateur.vue":()=>n(()=>import(`./FicheUtilisateur-BA6nPue9.js`).then(e=>e.default),[],import.meta.url)});async function a(n){let a=e(n.pgm),o=a?await i[`../fiches/${a}.vue`]?.():void 0;return{fiche:n,aides:r,libelles:o?t(o):[]}}export{a as contexteTest};