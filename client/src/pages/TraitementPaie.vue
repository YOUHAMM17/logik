<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { avertir, demander, informer } from '../boites.ts';
import { contexte } from '../session.ts';
import { formater, lireMontant } from '../../../moteur/montants.ts';
import { compter } from '../../../moteur/texte.ts';
import { ErreurMetier } from '../../../moteur/erreurs.ts';
import type { Reponse } from '../../../moteur/index.ts';

interface Rangee { code: string; nom: string; poste: string; heures: string; supplementaires: string }
const router = useRouter();
const rangees = ref<Rangee[]>([]);
const date = ref(contexte.value!.aujourdhui);
const calcul = ref<Reponse<'paies.calculer'> | null>(null);
const enCours = ref(false);
const dejaPayees = ref<string[]>([]);
async function preparer() {
  const p = await appeler('paies.preparer', {});
  dejaPayees.value = p.dejaPayees;
  return p.employes;
}
const ligne = (code: string) => calcul.value?.lignes.find((l) => l.employe === code);

/** Les heures ont deux décimales, comme les montants : même lecture, même refus d'une saisie ambiguë. */
const heures = computed(() => rangees.value.map((r) => {
  const [normales, supplementaires] = [r.heures, r.supplementaires].map((t) => lireMontant(t.trim() || '0'));
  if (normales == null || supplementaires == null) return { nom: r.nom, invalide: true as const };
  return { invalide: false as const, employe: r.code, heures: normales, supplementaires };
}));
function saisies() {
  return heures.value.map((h) => {
    if (h.invalide) throw new ErreurMetier(9046, `Les heures de ${h.nom} sont invalides (entre 0 et 200).`);
    return { employe: h.employe, heures: h.heures, supplementaires: h.supplementaires };
  });
}
async function calculer(): Promise<void> {
  try { calcul.value = await appeler('paies.calculer', { heures: saisies() }); } catch (e) { await avertir(e); }
}
async function inscrire(): Promise<void> {
  if (enCours.value) return;
  if (dejaPayees.value.includes(date.value) && await demander(`Une paie est déjà inscrite au ${date.value}. En inscrire une autre ?`, 'Inscrire quand même', 'Revenir') !== 'Inscrire quand même') return;
  enCours.value = true;
  try {
    const p = await appeler('paies.enregistrer', { date: date.value, heures: saisies() });
    await informer(`Paie ${p.no} inscrite : ${formater(p.net)} $ versés à ${compter(p.lignes.length, 'employé')}.`);
    await router.push('/grille/paies');
  } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
watch(rangees, () => { calcul.value = null; }, { deep: true });
onMounted(async () => {
  document.title = 'Traitement de la paie | Logik';
  try { rangees.value = await preparer().then((l) => l.map((e) => ({ code: e.code, nom: e.nom, poste: e.poste, heures: formater(e.heures), supplementaires: '0,00' }))); } catch (e) { await avertir(e); }
});
</script>

<template>
  <section class="grille">
    <form class="outils" @submit.prevent="calculer">
      <h1>Traitement de la paie</h1>
      <div class="groupe"><label for="datepaie">Date de paie</label><input id="datepaie" v-model="date" type="date" /></div>
      <div class="groupe actions"><button class="bouton"><Icone nom="jouer" :taille="16" />Calculer</button><button type="button" class="bouton" :disabled="!calcul || enCours" @click="inscrire"><Icone nom="enregistrer" :taille="16" />Inscrire la paie</button></div>
    </form>
    <div class="defilement">
      <p class="mode-emploi">Taux de retenue uniformes et <b>fictifs</b> : ce prototype n'applique ni les tables, ni les exemptions, ni les plafonds d'une vraie paie.</p>
      <table role="grid" aria-label="Paie en préparation">
        <thead><tr><th>Employé</th><th>Poste</th><th class="montant">Heures</th><th class="montant">Supplém.</th><th class="montant">Brut</th><th class="montant">Impôt</th><th class="montant">RRQ</th><th class="montant">RQAP</th><th class="montant">AE</th><th class="montant">Net</th></tr></thead>
        <tbody>
          <tr v-for="r in rangees" :key="r.code">
            <td role="gridcell">{{ r.nom }}</td><td role="gridcell">{{ r.poste }}</td>
            <td role="gridcell"><input v-model="r.heures" class="montant heures" inputmode="decimal" :aria-label="`Heures ${r.nom}`" /></td>
            <td role="gridcell"><input v-model="r.supplementaires" class="montant heures" inputmode="decimal" :aria-label="`Heures supplémentaires ${r.nom}`" /></td>
            <td v-for="k in (['brut', 'impot', 'rrq', 'rqap', 'ae', 'net'] as const)" :key="k" role="gridcell" class="montant">{{ ligne(r.code) ? formater(ligne(r.code)![k]) : '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer class="grille-pied"><b role="status">{{ calcul ? `Brut ${formater(calcul.brut)} · Retenues ${formater(calcul.retenues)} · Net ${formater(calcul.net)} · Charges de l'employeur ${formater(calcul.chargesEmployeur)}` : 'Calculez la paie avant de l\'inscrire.' }}</b></footer>
  </section>
</template>
