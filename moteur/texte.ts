/** « 1 facture », « 3 factures » : le pluriel se donne quand il n'est pas un simple s. */
export const compter = (n: number, singulier: string, pluriel = singulier.split(' ').map((m) => (/[sx]$/.test(m) ? m : `${m}s`)).join(' ')) => `${n} ${n > 1 ? pluriel : singulier}`;
