import { formater, lireMontant } from '../../../moteur/montants.ts';

/** Assez grand pour lire une facture, assez petit pour un envoi rapide. */
const COTE_MAX = 1_400;

/** Réduit la photo dans la page. La redessiner efface aussi ses métadonnées : lieu, date et appareil ne partent pas. */
export async function reduire(fichier: Blob): Promise<string> {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' }).catch(() => { throw new Error("Ce fichier n'est pas une image lisible. Essayez en JPEG ou en PNG."); });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext('2d')!.drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL('image/jpeg', 0.82);
}

/** Photo fictive : une facture de papier, de travers sur une table, avec une ombre. Dessinée ici pour porter la date du jour. */
export function photoExemple(jour: string): string {
  const toile = document.createElement('canvas');
  toile.width = 1_000;
  toile.height = 1_300;
  const c = toile.getContext('2d')!;
  const bois = c.createLinearGradient(0, 0, 1_000, 1_300);
  bois.addColorStop(0, '#8d6b4a'); bois.addColorStop(1, '#5f452d');
  c.fillStyle = bois; c.fillRect(0, 0, 1_000, 1_300);
  c.translate(500, 650); c.rotate(-0.035); c.translate(-400, -560);
  c.shadowColor = 'rgb(0 0 0 / .5)'; c.shadowBlur = 40; c.shadowOffsetY = 14;
  c.fillStyle = '#f6f3ea'; c.fillRect(0, 0, 800, 1_120);
  c.shadowColor = 'transparent';
  c.fillStyle = '#222';
  const ecrire = (t: string, x: number, y: number, taille = 24, gras = false, droite = false) => { c.font = `${gras ? 'bold ' : ''}${taille}px Georgia, serif`; c.textAlign = droite ? 'right' : 'left'; c.fillText(t, x, y); };
  const lignes: [string, string][] = [['Débouchage de la conduite, buanderie', '285,00'], ['Joint et raccord de cuivre', '96,40']];
  const sous = lignes.reduce((s, [, m]) => s + lireMontant(m)!, 0);
  const [tps, tvq] = [Math.round(sous * 0.05), Math.round(sous * 0.09975)];
  ecrire('PLOMBERIE RIVE-CLAIRE INC.', 60, 100, 36, true);
  ecrire('120, rue des Lilas, Longueuil (exemple fictif)', 60, 140, 20);
  ecrire('FACTURE  RC-20533', 60, 230, 30, true);
  ecrire(`Date : ${jour}`, 60, 275);
  ecrire('Description', 60, 370, 22, true); ecrire('Montant', 740, 370, 22, true, true);
  c.fillRect(60, 385, 680, 2);
  lignes.forEach(([texte, m], i) => { ecrire(texte, 60, 430 + i * 46); ecrire(m, 740, 430 + i * 46, 24, false, true); });
  c.fillRect(60, 520, 680, 1);
  [['Sous-total', sous], ['TPS 5 %', tps], ['TVQ 9,975 %', tvq]].forEach(([t, m], i) => { ecrire(String(t), 420, 570 + i * 42); ecrire(formater(Number(m)), 740, 570 + i * 42, 24, false, true); });
  ecrire('TOTAL À PAYER', 420, 720, 26, true); ecrire(`${formater(sous + tps + tvq)} $`, 740, 720, 26, true, true);
  ecrire('Payable en 30 jours. Merci de votre confiance.', 60, 860, 20);
  const ombre = c.createLinearGradient(0, 0, 800, 1_120);
  ombre.addColorStop(0.3, 'rgb(0 0 0 / 0)'); ombre.addColorStop(1, 'rgb(0 0 0 / .32)');
  c.fillStyle = ombre; c.fillRect(0, 0, 800, 1_120);
  return toile.toDataURL('image/jpeg', 0.8);
}
