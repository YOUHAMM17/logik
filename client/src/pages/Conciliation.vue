<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from '../ia/ProvenanceIA.vue';
import AvisRelais from '../ia/AvisRelais.vue';
import { ia } from '../ia/service.ts';
import { appeler } from '../api.ts';
import { avertir, informer } from '../boites.ts';
import { completerReglement, verifierReglement, type PropositionReglement, type Rapprochement } from '../../../moteur/ia/banque.ts';
import { formater } from '../../../moteur/montants.ts';
import { libellePeriode } from '../../../moteur/dates.ts';
import { compter } from '../../../moteur/texte.ts';
import type { ReponseIA } from '../../../moteur/ia/contrats.ts';
import type { LigneReleve } from '../../../moteur/types.ts';
import type { Reponse } from '../../../moteur/index.ts';

const vue = ref<Reponse<'conciliation.lire'> | null>(null);
const csv = ref('');
const enCours = ref(false);
const reponse = ref<ReponseIA<Rapprochement> | null>(null);
/** Ligne en train d'être réglée : l'IA ou une règle la préremplit, la personne décide. */
const choix = ref<{ ligne: number; transactions: number[]; compte: string } | null>(null);
const message = ref('');

const MODES = { exact: 'Apparié par le code', manuel: 'Apparié par vous', ecart: 'Apparié, écart inscrit', ecriture: 'Écriture ajoutée' };
const releve = computed(() => vue.value?.releve ?? null);
const etat = computed(() => vue.value?.etat ?? null);
const restantes = computed(() => releve.value?.lignes.filter((l) => l.mode === null) ?? []);
const reglees = computed(() => releve.value?.lignes.filter((l) => l.mode !== null) ?? []);
const enChoix = computed(() => restantes.value.find((l) => l.no === choix.value?.ligne) ?? null);
const ecart = computed(() => (enChoix.value ? enChoix.value.montant - (etat.value?.circulation.filter((m) => choix.value!.transactions.includes(m.no)).reduce((s, m) => s + m.montant, 0) ?? 0) : 0));

function propositionDe(l: LigneReleve): { origine: string; texte: string; detail: string; ok: boolean; reglement: { transactions: number[]; compte: string } | null } | null {
  const g = vue.value!.groupes.find((x) => x.ligne === l.no);
  if (g) return { origine: 'Le code propose', ok: true, texte: `Dépôt groupé : les transactions ${g.transactions.join(' et ')} totalisent exactement ce montant.`, detail: 'Les montants concordent', reglement: { transactions: g.transactions, compte: '' } };
  const brute: PropositionReglement | undefined = reponse.value?.donnees.propositions.find((x) => x.ligne === l.no);
  if (!brute || !vue.value!.pourIA!.lignes.some((x) => x.no === l.no)) return null;
  const p = completerReglement(vue.value!.pourIA!, brute);
  const v = verifierReglement(vue.value!.pourIA!, p);
  const cible = [p.transactions.length ? `transaction ${p.transactions.join(', ')}` : '', p.compte ?? ''].filter(Boolean).join(', compte ');
  return { origine: reponse.value!.mode === 'secours' ? 'Une règle propose' : "L'IA propose", ok: v.ok, texte: `${p.explication}${cible ? ` (${cible})` : ''}`, detail: v.detail, reglement: v.ok && p.action !== 'examiner' ? { transactions: p.transactions, compte: p.compte ?? '' } : null };
}

async function charger(): Promise<void> { vue.value = await appeler('conciliation.lire', {}); choix.value = null; }
async function faire(action: () => Promise<string>): Promise<void> {
  try { message.value = await action(); await charger(); } catch (e) { await avertir(e); }
}
const importer = () => faire(async () => { const { exacts } = await appeler('conciliation.importer', { csv: csv.value }); csv.value = ''; reponse.value = null; return `${compter(exacts, 'ligne')} appariées sans aucun doute.`; });
const regler = () => faire(async () => {
  const { ligne, transactions, compte } = choix.value!;
  await appeler('conciliation.regler', { ligne, transactions, compte: compte || null });
  return `Ligne ${ligne} réglée.`;
});
const detacher = (ligne: number) => faire(async () => { await appeler('conciliation.detacher', { ligne }); return `Ligne ${ligne} détachée.`; });
async function conclure(): Promise<void> {
  try {
    const r = await appeler('conciliation.conclure', {});
    await charger();
    reponse.value = null;
    await informer(`${libellePeriode(r.periode)} est concilié : le relevé et le grand livre concordent au cent près.`);
  } catch (e) { await avertir(e); }
}
async function demanderIA(): Promise<void> {
  enCours.value = true;
  try { reponse.value = await ia.conciliation(vue.value!.pourIA!); } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
async function lireFichier(e: Event): Promise<void> { csv.value = await (e.target as HTMLInputElement).files?.[0]?.text() ?? ''; }
onMounted(() => { document.title = 'Conciliation bancaire | Logik'; charger().catch(avertir); });
</script>

<template>
  <section v-if="vue" class="document conciliation">
    <h1>Conciliation bancaire</h1>
    <p>Le code apparie ce qui est certain. L'IA ne propose que pour le reste. Rien ne s'inscrit au grand livre sans votre accord.</p>

    <template v-if="!releve || !etat">
      <p v-for="c in vue.concilies.slice(-1)" :key="c.periode" class="verdict ok" role="status"><b>{{ libellePeriode(c.periode) }} : concilié</b> {{ c.lignes }} lignes, solde de {{ formater(c.soldeFin) }}.</p>
      <p v-if="!vue.prochaine" class="vide">Tous les mois écoulés sont conciliés.</p>
      <template v-else>
        <h2>Relevé de {{ libellePeriode(vue.prochaine) }}</h2>
        <p class="choix"><button class="bouton" @click="csv = vue.exemple ?? ''">Charger le relevé d'exemple</button><label class="bouton">Choisir un fichier CSV<input type="file" accept=".csv,text/csv" class="fichier" @change="lireFichier" /></label></p>
        <textarea v-model="csv" rows="12" aria-label="Relevé bancaire" spellcheck="false" placeholder="Date;Description;Retrait;Dépôt;Solde" />
        <button class="bouton principal" :disabled="!csv.trim()" @click="importer"><Icone nom="crochet" />Importer le relevé</button>
      </template>
    </template>

    <template v-else>
      <dl class="equation" :class="{ juste: etat.ecart === 0 }" aria-label="Preuve de la conciliation">
        <div><dt>Solde du relevé, {{ libellePeriode(releve.periode) }}</dt><dd>{{ formater(etat.soldeReleve) }}</dd></div>
        <div><dt>+ En circulation ({{ etat.circulation.length }})</dt><dd>{{ formater(etat.soldeAjuste - etat.soldeReleve) }}</dd></div>
        <div><dt>= Solde ajusté</dt><dd>{{ formater(etat.soldeAjuste) }}</dd></div>
        <div><dt>Solde au grand livre</dt><dd>{{ formater(etat.soldeGL) }}</dd></div>
        <div class="ecart"><dt>Écart</dt><dd>{{ formater(etat.ecart) }}</dd></div>
      </dl>
      <p class="commande"><button class="bouton principal" :disabled="etat.restantes > 0 || etat.ecart !== 0" @click="conclure"><Icone nom="crochet" />Conclure la conciliation</button><b v-if="message" role="status">{{ message }}</b></p>

      <template v-if="restantes.length">
        <h2>{{ compter(restantes.length, 'ligne') }} à régler</h2>
        <p v-if="vue.pourIA!.lignes.length" class="commande"><button class="bouton" :disabled="enCours" @click="demanderIA"><Icone nom="ia" />{{ enCours ? 'Recherche en cours…' : "Demander des propositions à l'IA" }}</button></p>
        <AvisRelais />
        <ProvenanceIA v-if="reponse" :reponse="reponse" />
        <article v-for="l in restantes" :key="l.no" class="a-regler" :class="{ choisie: choix?.ligne === l.no }" :aria-label="`Ligne ${l.no}`">
          <header><span>{{ l.date }}</span><b>{{ l.description }}</b><b class="montant">{{ formater(l.montant) }}</b></header>
          <p v-for="p in [propositionDe(l)].filter((x) => x !== null)" :key="p.origine" class="proposition"><b>{{ p.origine }} :</b> {{ p.texte }} <i :class="p.ok ? 'succes' : 'erreur'">{{ p.detail }}.</i></p>
          <p v-if="choix?.ligne !== l.no" class="commande"><button v-for="r in [propositionDe(l)?.reglement].filter((x) => x)" :key="l.no" class="bouton" @click="choix = { ligne: l.no, ...r! }">Reprendre cette proposition</button>
            <button class="bouton" @click="choix = { ligne: l.no, transactions: [], compte: '' }">Régler à la main</button></p>
          <form v-else @submit.prevent="regler">
            <fieldset><legend>Transactions en circulation</legend>
              <label v-for="m in etat.circulation.filter((x) => Math.sign(x.montant) === Math.sign(l.montant))" :key="m.no" class="case"><input v-model="choix!.transactions" type="checkbox" :value="m.no" /> {{ m.no }}, {{ m.date }}, {{ m.description }} : <b>{{ formater(m.montant) }}</b></label>
            </fieldset>
            <p v-if="ecart === 0" class="succes"><b>Les montants concordent.</b></p>
            <p v-else><label>Écart de <b>{{ formater(ecart) }}</b> à inscrire au compte <select v-model="choix!.compte"><option value="">Choisir…</option><option v-for="c in vue.comptes" :key="c.code" :value="c.code">{{ c.code }} - {{ c.nom }}</option></select></label></p>
            <p class="commande"><button class="bouton principal" :disabled="ecart !== 0 && !choix!.compte">{{ ecart === 0 ? 'Apparier' : "Inscrire l'écriture et apparier" }}</button><button type="button" class="bouton" @click="choix = null">Revenir</button></p>
          </form>
        </article>
      </template>
      <p v-else class="verdict ok"><b>Toutes les lignes sont réglées.</b> {{ etat.ecart === 0 ? "L'écart est nul : vous pouvez conclure." : 'Il reste un écart : le solde de départ du relevé ne suit pas le grand livre.' }}</p>

      <h2>En circulation</h2>
      <p class="aide">Inscrites au grand livre, pas encore passées à la banque.</p>
      <div class="defile"><table class="lignes"><thead><tr><th># Trans.</th><th>Date</th><th>Description</th><th class="montant">Montant</th></tr></thead>
        <tbody><tr v-for="m in etat.circulation" :key="m.no"><td>{{ m.no }}</td><td>{{ m.date }}</td><td>{{ m.description }}</td><td class="montant">{{ formater(m.montant) }}</td></tr></tbody></table></div>
      <h2>Lignes réglées</h2>
      <div class="defile"><table class="lignes"><thead><tr><th>Date</th><th>Libellé de la banque</th><th>Règlement</th><th># Trans.</th><th class="montant">Montant</th><th /></tr></thead>
        <tbody><tr v-for="l in reglees" :key="l.no"><td>{{ l.date }}</td><td>{{ l.description }}</td><td>{{ MODES[l.mode!] }}</td><td>{{ l.transactions.join(', ') }}</td><td class="montant">{{ formater(l.montant) }}</td><td><button v-if="l.mode === 'exact' || l.mode === 'manuel'" class="lien" :aria-label="`Détacher la ligne ${l.no}`" @click="detacher(l.no)">Détacher</button></td></tr></tbody></table></div>
    </template>
  </section>
</template>
