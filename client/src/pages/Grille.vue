<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import { appeler } from '../api.ts';
import { avertir, demander } from '../boites.ts';
import { ouvrirFenetre, surMaj } from '../fenetres.ts';
import { formater } from '../../../moteur/montants.ts';
import { OPERATEURS, type ColonneGrille, type DemandeGrille, type Filtre } from '../../../moteur/grilles.ts';
import type { NomAction, Reponse } from '../../../moteur/index.ts';
import { exporterCsv } from '../export.ts';

const props = defineProps<{ grille: string }>();
const router = useRouter();

const donnees = ref<Reponse<'grille.lire'> | null>(null);
const tri = ref<NonNullable<DemandeGrille['tri']>>();
const filtres = ref<Filtre[]>([]);
const statut = ref<'actif' | 'inactif' | 'tous'>('actif');
const cachees = ref<string[]>([]);
const menuColonnes = ref(false);
const choisie = ref<string | null>(null);
const cleReglages = `logik.grille.${props.grille}`;

const TAILLES: Record<string, [number, number]> = {
  compte: [560, 440], periode: [460, 300], budget: [520, 320], utilisateur: [760, 640], decaissement: [820, 520], encaissement: [900, 620],
  employe: [600, 420], paie: [980, 520], audit: [900, 640],
};

const colonnes = computed(() => donnees.value?.colonnes.filter((c) => !cachees.value.includes(c.cle)) ?? []);

async function charger(): Promise<void> {
  try {
    const r = await appeler('grille.lire', { grille: props.grille, filtres: filtres.value, statut: statut.value, ...(tri.value ? { tri: tri.value } : {}) });
    donnees.value = r;
    tri.value = { ...r.tri };
    if (filtres.value.length === 0) filtres.value = [{ champ: r.filtreDefaut, operateur: 'CONTIENT', valeur: '' }];
    if (!r.lignes.some((l) => l.cle === choisie.value)) choisie.value = null;
    document.title = `${r.titre} | Logik`;
  } catch (e) {
    await avertir(e);
    if ((e as { statut?: number }).statut === 403) await router.push('/');
  }
}

function lireReglages(): void {
  try {
    const r = JSON.parse(localStorage.getItem(cleReglages) ?? 'null') as { tri: typeof tri.value; filtres: Filtre[]; cachees: string[] } | null;
    if (r) { tri.value = r.tri; filtres.value = r.filtres; cachees.value = r.cachees; }
  } catch { localStorage.removeItem(cleReglages); }
}
function sauverReglages(): void {
  localStorage.setItem(cleReglages, JSON.stringify({ tri: tri.value, filtres: filtres.value, cachees: cachees.value }));
}
async function retablir(): Promise<void> {
  localStorage.removeItem(cleReglages);
  tri.value = undefined; filtres.value = []; cachees.value = []; statut.value = 'actif';
  await charger();
}

async function trierPar(c: ColonneGrille): Promise<void> {
  tri.value = { champ: c.cle, sens: tri.value?.champ === c.cle && tri.value.sens === 'asc' ? 'desc' : 'asc' };
  await charger();
}
function basculerColonne(cle: string): void {
  cachees.value = cachees.value.includes(cle) ? cachees.value.filter((c) => c !== cle) : [...cachees.value, cle];
}

function ouvrirFiche(cle?: string): void {
  const fiche = donnees.value?.fiche;
  if (!fiche) return;
  ouvrirFenetre(router, `/fiche/${fiche}${cle === undefined ? '' : `/${encodeURIComponent(cle)}`}`, ...(TAILLES[fiche] ?? [1180, 760]));
}

/** Détruire un enregistrement de maintenance, ou annuler une transaction par écriture inverse. */
async function supprimer(): Promise<void> {
  const d = donnees.value;
  if (!d?.suppression || !choisie.value) return;
  const detruire = d.suppression === 'detruire';
  const verbe = detruire ? 'Détruire' : 'Annuler la transaction';
  const question = detruire ? `Voulez-vous vraiment détruire « ${choisie.value} » ?` : `Voulez-vous annuler « ${choisie.value} » ? Une écriture inverse sera inscrite.`;
  if (await demander(question, verbe, 'Conserver') !== verbe) return;
  const cleParametre = props.grille === 'encaissements' ? 'lot' : detruire ? 'code' : 'no';
  try {
    const action = `${props.grille}.${detruire ? 'detruire' : 'annuler'}` as NomAction;
    await appeler(action, { [cleParametre]: detruire ? choisie.value : Number(choisie.value) } as never);
    await charger();
  } catch (e) { await avertir(e); }
}

const afficher = (v: string | number, c: ColonneGrille) => (c.type === 'montant' ? formater(Number(v)) : v);

function exporter(): void {
  const d = donnees.value!;
  exporterCsv(d.titre, colonnes.value.map((c) => c.titre), d.lignes.map((l) => colonnes.value.map((c) => afficher(l.valeurs[c.cle]!, c))));
}

function clavier(e: KeyboardEvent, cle: string): void {
  if (e.key === 'Enter') { ouvrirFiche(cle); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const voisine = (e.currentTarget as HTMLElement)[e.key === 'ArrowDown' ? 'nextElementSibling' : 'previousElementSibling'] as HTMLElement | null;
  voisine?.focus();
}

let arreter = () => {};
onMounted(async () => { lireReglages(); arreter = surMaj(() => void charger()); await charger(); });
onBeforeUnmount(() => arreter());
</script>

<template>
  <section v-if="donnees" class="grille">
    <form class="outils" @submit.prevent="charger">
      <h1>{{ donnees.titre }}</h1>
      <div class="groupe colonnes">
        <span class="etiquette">Colonnes affichées</span>
        <button type="button" class="deroulant" :aria-expanded="menuColonnes" @click="menuColonnes = !menuColonnes">{{ cachees.length ? `${colonnes.length} sur ${donnees.colonnes.length}` : 'Tous' }}</button>
        <ul v-if="menuColonnes" class="menu-colonnes">
          <li v-for="c in donnees.colonnes" :key="c.cle"><label><input type="checkbox" :checked="!cachees.includes(c.cle)" :disabled="colonnes.length === 1 && !cachees.includes(c.cle)" @change="basculerColonne(c.cle)" /> {{ c.titre }}</label></li>
        </ul>
      </div>
      <div v-if="tri" class="groupe">
        <span class="etiquette">Tri</span>
        <select v-model="tri.champ" aria-label="Champ du tri" @change="charger"><option v-for="c in donnees.colonnes" :key="c.cle" :value="c.cle">{{ c.titre }}</option></select>
        <select v-model="tri.sens" aria-label="Sens du tri" @change="charger"><option value="asc">Croissant</option><option value="desc">Décroissant</option></select>
      </div>
      <div class="groupe filtres">
        <span class="etiquette">Filtres</span>
        <div>
          <div v-for="(f, i) in filtres" :key="i" class="filtre">
            <select v-model="f.champ" aria-label="Champ du filtre"><option v-for="c in donnees.colonnes" :key="c.cle" :value="c.cle">{{ c.titre }}</option></select>
            <select v-model="f.operateur" aria-label="Opérateur du filtre"><option v-for="o in OPERATEURS" :key="o">{{ o }}</option></select>
            <input v-model="f.valeur" aria-label="Valeur du filtre" />
            <button v-if="i === 0" type="button" class="icone" title="Ajouter un filtre" @click="filtres.push({ champ: donnees.filtreDefaut, operateur: 'CONTIENT', valeur: '' })"><b>+</b></button>
            <button v-else type="button" class="icone" title="Retirer ce filtre" @click="filtres.splice(i, 1); charger()"><b>−</b></button>
          </div>
        </div>
        <button class="icone" title="Rechercher"><Icone nom="recherche" /></button>
        <button type="button" class="icone" title="Rétablir les réglages" @click="retablir"><Icone nom="retablir" /></button>
        <button type="button" class="icone" title="Enregistrer les réglages de la grille" @click="sauverReglages"><Icone nom="enregistrer" /></button>
      </div>
      <div class="groupe actions">
        <button type="button" class="icone" title="Exporter en CSV" @click="exporter"><Icone nom="excel" /></button>
        <button v-if="donnees.suppression" type="button" class="icone" :title="donnees.suppression === 'detruire' ? 'Détruire' : 'Annuler la transaction'" :disabled="!choisie" @click="supprimer"><Icone nom="corbeille" /></button>
        <button v-if="donnees.fiche" type="button" class="icone" title="Modifier" :disabled="!choisie" @click="ouvrirFiche(choisie!)"><Icone nom="modifier" /></button>
        <button v-if="donnees.creation" type="button" class="icone" title="Ajouter" @click="ouvrirFiche()"><Icone nom="ajout" /></button>
      </div>
    </form>
    <div class="defilement">
      <table role="grid" :aria-label="donnees.titre">
        <colgroup><col v-for="c in colonnes" :key="c.cle" :style="{ width: `${c.largeur}px` }" /><col /></colgroup>
        <thead><tr>
          <th v-for="c in colonnes" :key="c.cle" scope="col" :class="c.type" :aria-sort="tri?.champ === c.cle ? (tri.sens === 'asc' ? 'ascending' : 'descending') : 'none'">
            <button type="button" @click="trierPar(c)">{{ c.titre }}<i v-if="tri?.champ === c.cle" aria-hidden="true">{{ tri.sens === 'asc' ? '▲' : '▼' }}</i></button>
          </th><td />
        </tr></thead>
        <tbody>
          <tr v-for="l in donnees.lignes" :key="l.cle" tabindex="0" :class="{ choisie: choisie === l.cle, alerte: l.alerte }" :aria-selected="choisie === l.cle"
            @click="choisie = l.cle" @focus="choisie = l.cle" @dblclick="ouvrirFiche(l.cle)" @keydown="clavier($event, l.cle)">
            <td v-for="c in colonnes" :key="c.cle" role="gridcell" :class="c.type">{{ afficher(l.valeurs[c.cle]!, c) }}</td><td />
          </tr>
        </tbody>
      </table>
      <p v-if="donnees.lignes.length === 0" class="vide">Aucun élément ne correspond aux filtres.</p>
    </div>
    <footer class="grille-pied">
      <fieldset v-if="donnees.avecStatut">
        <legend>Statut</legend>
        <label v-for="s in (['actif', 'inactif', 'tous'] as const)" :key="s"><input v-model="statut" type="radio" name="statut" :value="s" @change="charger" /> {{ s[0]!.toUpperCase() + s.slice(1) }}</label>
      </fieldset>
      <span v-if="donnees.lignes.some((l) => l.alerte)" class="legende">En rouge : {{ grille === 'encaissements' ? 'montant non distribué' : 'en retard de plus de 30 jours' }}</span>
      <span v-if="donnees.note">{{ donnees.note }}.</span>
      <b role="status">{{ donnees.lignes.length }} élément(s) trouvé(s)</b>
    </footer>
  </section>
</template>
