/** Fichier CSV lisible par Excel en français : séparateur « ; » et marque d'ordre des octets. */
export function exporterCsv(titre: string, entetes: string[], lignes: (string | number | null)[][]): void {
  const proteger = (v: string | number | null) => {
    // Une cellule qui commence par = + - @ serait exécutée comme formule par Excel.
    const texte = String(v ?? '').replace(/\u00a0/g, ' ');
    const sur = /^[=+@]|^-(?![\d ,]+$)/.test(texte) ? `'${texte}` : texte;
    return /[;"\n]/.test(sur) ? `"${sur.replaceAll('"', '""')}"` : sur;
  };
  const contenu = `\uFEFF${[entetes, ...lignes].map((l) => l.map(proteger).join(';')).join('\r\n')}`;
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
  lien.download = `${titre.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z0-9]+/g, '_')}.csv`;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}
