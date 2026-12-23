<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Icone from '../composants/Icone.vue';
import ProvenanceIA from './ProvenanceIA.vue';
import ListeControles from './ListeControles.vue';
import AvisRelais from './AvisRelais.vue';
import { relais } from './relais.ts';
import { photoExemple, reduire } from './photo.ts';
import { ia } from './service.ts';
import { brouillonIA } from './brouillon.ts';
import { appeler } from '../api.ts';
import { avertir } from '../boites.ts';
import { ouvrirFenetre } from '../fenetres.ts';
import { contexte } from '../session.ts';
import { exemplesFactures, remarqueContredite, type PropositionFacture } from '../../../moteur/ia/saisie.ts';
import { formater } from '../../../moteur/montants.ts';
import type { ReponseIA } from '../../../moteur/ia/contrats.ts';
import type { Reponse } from '../../../moteur/index.ts';

const router = useRouter();
const exemples = exemplesFactures(contexte.value!.aujourdhui);
const texte = ref(exemples[0]!.texte);
const but = computed(() => exemples.find((e) => e.texte === texte.value)?.but);
const reponse = ref<ReponseIA<PropositionFacture> | null>(null);
const verification = ref<Reponse<'ia.verifierSaisie'> | null>(null);
const enCours = ref(false);
const photo = ref('');
const lecture = ref(false);

onMounted(() => { document.title = 'Saisie assistée de facture | Logik'; });
watch(texte, () => { reponse.value = null; verification.value = null; });

async function analyser(): Promise<void> {
  enCours.value = true;
  reponse.value = null;
  try {
    const lu = texte.value;
    const r = await ia.saisie(lu);
    verification.value = await appeler('ia.verifierSaisie', { texte: lu, proposition: r.donnees });
    reponse.value = r;
  } catch (e) { await avertir(e); } finally { enCours.value = false; }
}
/** La photo devient un texte, et ce texte passe par le même chemin que tous les autres. */
async function lirePhoto(image: () => string | Promise<string>): Promise<void> {
  lecture.value = true;
  try {
    photo.value = await image();
    texte.value = await ia.transcrire(photo.value);
  } catch (e) { photo.value = ''; await avertir(e); } finally { lecture.value = false; }
}
function choisirPhoto(e: Event): void {
  const champ = e.target as HTMLInputElement;
  const fichier = champ.files?.[0];
  if (fichier) void lirePhoto(() => reduire(fichier));
  champ.value = '';
}
function ouvrirDansFacture(): void {
  const { brouillon, controles } = verification.value!;
  brouillonIA.deposer({ saisie: brouillon, alertes: controles.filter((c) => !c.ok).map((c) => `${c.nom} : ${c.detail}`) });
  ouvrirFenetre(router, '/fiche/factureCap');
}
const argent = (v: number) => formater(Math.round(v * 100));
</script>

<template>
  <section class="document">
    <h1>Saisie assistée de facture</h1>
    <p>L'IA lit la facture et propose une écriture. Le code la contrôle avec les mêmes règles que la saisie manuelle. Rien ne s'inscrit sans votre accord.</p>
    <AvisRelais />
    <div class="deux larges">
      <div>
        <h2>Texte de la facture</h2>
        <p class="choix"><button v-for="e in exemples" :key="e.cle" class="bouton" :aria-pressed="texte === e.texte" @click="texte = e.texte; photo = ''">{{ e.titre }}</button></p>
        <template v-if="relais">
          <p class="choix"><label class="bouton"><Icone nom="ia" :taille="16" />{{ lecture ? 'Lecture de la photo…' : 'Photographier une facture' }}<input type="file" accept="image/*" class="fichier" :disabled="lecture" @change="choisirPhoto" /></label>
            <button class="bouton" :disabled="lecture" @click="lirePhoto(() => photoExemple(contexte!.aujourdhui))">Essayer avec une photo d'exemple</button></p>
          <p v-if="photo" class="photo"><img :src="photo" alt="Facture photographiée" /><span>{{ lecture ? "L'IA transcrit la photo…" : 'Voici ce que l\'IA a lu. Comparez avec la photo, corrigez au besoin, puis analysez.' }}</span></p>
        </template>
        <textarea v-model="texte" rows="17" aria-label="Texte de la facture" spellcheck="false" />
        <p v-if="but" class="aide">{{ but }}</p>
        <button class="bouton principal" :disabled="enCours || lecture || !texte.trim()" @click="analyser"><Icone nom="ia" />{{ enCours ? 'Analyse en cours…' : 'Analyser la facture' }}</button>
      </div>
      <div aria-live="polite">
        <h2>Proposition</h2>
        <p v-if="!reponse" class="vide">{{ enCours ? "L'IA lit la facture…" : 'La proposition et ses contrôles apparaîtront ici.' }}</p>
        <template v-else-if="verification">
          <ProvenanceIA :reponse="reponse" />
          <dl class="fiche-lue"><dt>Fournisseur</dt><dd>{{ reponse.donnees.fournisseurCode ?? 'Non trouvé' }} · {{ reponse.donnees.fournisseurLu }}</dd><dt>Facture</dt><dd>{{ reponse.donnees.noFacture }}, {{ reponse.donnees.date }}</dd></dl>
          <div class="defile"><table class="lignes"><thead><tr><th>Compte GL</th><th>Description</th><th class="montant">Montant</th></tr></thead>
            <tbody><tr v-for="(l, i) in reponse.donnees.lignes" :key="i"><td>{{ l.compte }}</td><td>{{ l.commentaire }}</td><td class="montant">{{ argent(l.montant) }}</td></tr></tbody>
            <tfoot><tr><td /><td>TPS</td><td class="montant">{{ argent(reponse.donnees.tps) }}</td></tr><tr><td /><td>TVQ</td><td class="montant">{{ argent(reponse.donnees.tvq) }}</td></tr><tr><td /><td><b>Total lu</b></td><td class="montant"><b>{{ argent(reponse.donnees.total) }}</b></td></tr></tfoot></table></div>
          <p v-for="r in reponse.donnees.remarques" :key="r" class="remarque">{{ r }}<b v-if="remarqueContredite(r, verification.controles)" class="succes"> Contredit par le calcul de Logik : les taxes et le total sont justes.</b></p>
          <h2>Contrôles du code</h2>
          <ListeControles :controles="verification.controles" />
          <button class="bouton principal" @click="ouvrirDansFacture">{{ verification.accepte ? 'Ouvrir dans la fiche facture' : 'Corriger dans la fiche facture' }}</button>
        </template>
      </div>
    </div>
  </section>
</template>
