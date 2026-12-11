/**
 * Mode histoire : une suite d'adversaires (l'ordinateur) de plus en plus forts. On débloque le chapitre suivant
 * en gagnant le précédent. Étoiles : 1 = victoire, +1 si on a coupé au moins 2 pions, +1 si aucun pion adverse
 * n'est arrivé au centre. Progression gardée sur l'appareil (`thaayam:campagne`).
 */
import { nouvellePartie, geometrie, aGagne, allies } from './partie.js';
import { REGLES_PAR_DEFAUT, copieRegles } from './regles.js';

/** Chapitres dans l'ordre. noms : adversaires (places 1, 2, 3). Textes : clés `<cle>Nom` et `<cle>Intro`. */
export const CHAPITRES = [
  { cle: 'cpPaati', icone: '👵', niveau: 'facile', pions: 2, noms: ['Paati Valli'] },
  { cle: 'cpThambi', icone: '👦', niveau: 'facile', pions: 3, noms: ['Thambi Kumar'] },
  { cle: 'cpAkka', icone: '👧', niveau: 'normal', pions: 3, noms: ['Akka Meena'] },
  { cle: 'cpMaama', icone: '👨', niveau: 'normal', pions: 4, noms: ['Maama Raju'] },
  { cle: 'cpJumeaux', icone: '👫', niveau: 'normal', pions: 3, noms: ['Arun', 'Anu'] },
  { cle: 'cpPecheur', icone: '🎣', niveau: 'fort', style: 'prudent', pions: 4, noms: ['Murugan'] },
  { cle: 'cpMarchande', icone: '🧺', niveau: 'fort', style: 'agressif', pions: 4, noms: ['Selvi'] },
  { cle: 'cpMaitre', icone: '📚', niveau: 'fort', pions: 4, noms: ['Ganesh', 'Lakshmi'] },
  { cle: 'cpSage', icone: '🧘', niveau: 'expert', style: 'prudent', pions: 4, noms: ['Swami'] },
  { cle: 'cpGuerrier', icone: '⚔️', niveau: 'expert', style: 'agressif', pions: 4, noms: ['Vel'] },
  { cle: 'cpConseil', icone: '🏛️', niveau: 'expert', pions: 4, noms: ['Kandiah', 'Ponnu', 'Sivam'] },
  { cle: 'cpRaja', icone: '👑', niveau: 'expert', pions: 4, noms: ['Raja'] },
];
export const ETOILES_MAX = 3;

export const chapitre = (cle) => CHAPITRES.find((c) => c.cle === cle) || null;

/** Nouvelle partie d'un chapitre : le joueur (place 0) contre les adversaires du chapitre. */
export function nouvellePartieCampagne(cle, nom) {
  const ch = chapitre(cle);
  if (!ch) throw new Error('Chapitre inconnu');
  const regles = copieRegles(REGLES_PAR_DEFAUT);
  regles.nbPions = ch.pions;
  const joueurs = [{ nom: nom || 'Rouge' }, ...ch.noms.map((n) => ({ nom: n, ordi: ch.niveau, ...(ch.style ? { style: ch.style } : {}) }))];
  const e = nouvellePartie(regles, joueurs);
  e.campagne = cle;
  return e;
}

/** Étoiles d'une partie terminée (0 si perdue ou pas une partie du mode histoire) et le détail des critères. */
export function etoilesPartie(etat, moi = 0) {
  if (!etat || etat.phase !== 'fini' || !etat.campagne) return { etoiles: 0, gagne: false, coupes: false, intact: false };
  const gagne = aGagne(etat, moi);
  const g = geometrie(etat.regles, etat.joueurs.length);
  const coupes = (etat.joueurs[moi].captures || 0) >= 2;
  const intact = etat.joueurs.every((j, i) => allies(etat, i, moi) || j.pions.every((p) => p !== g.arrivee));
  return { etoiles: gagne ? 1 + (coupes ? 1 : 0) + (intact ? 1 : 0) : 0, gagne, coupes, intact };
}

export function normaliserCampagne(brut) {
  const etoiles = {};
  for (const ch of CHAPITRES) {
    const n = Number(brut && brut.etoiles && brut.etoiles[ch.cle]);
    if (n > 0) etoiles[ch.cle] = Math.min(ETOILES_MAX, Math.floor(n));
  }
  return { etoiles };
}

/** Enregistre le résultat : garde le meilleur nombre d'étoiles. Renvoie { campagne, nouvelles, debloque }. */
export function noterCampagne(brut, etat) {
  const c = normaliserCampagne(brut);
  const r = etoilesPartie(etat);
  if (!etat || !etat.campagne || !chapitre(etat.campagne)) return { campagne: c, nouvelles: 0, debloque: null, ...r };
  const avant = c.etoiles[etat.campagne] || 0;
  const nouvelles = Math.max(0, r.etoiles - avant);
  if (nouvelles) c.etoiles[etat.campagne] = r.etoiles;
  const i = CHAPITRES.findIndex((x) => x.cle === etat.campagne);
  const debloque = !avant && r.etoiles && CHAPITRES[i + 1] ? CHAPITRES[i + 1].cle : null;
  return { campagne: c, nouvelles, debloque, ...r };
}

/** Un chapitre est ouvert si c'est le premier ou si le précédent a été gagné. */
export function estDebloque(brut, cle) {
  const c = normaliserCampagne(brut);
  const i = CHAPITRES.findIndex((x) => x.cle === cle);
  return i === 0 || (i > 0 && (c.etoiles[CHAPITRES[i - 1].cle] || 0) > 0);
}

/** Liste pour l'affichage : [{ ...chapitre, etoiles, ouvert }], plus le total. */
export function etatCampagne(brut) {
  const c = normaliserCampagne(brut);
  const liste = CHAPITRES.map((ch) => ({ ...ch, etoiles: c.etoiles[ch.cle] || 0, ouvert: estDebloque(c, ch.cle) }));
  return { liste, total: liste.reduce((s, x) => s + x.etoiles, 0), max: CHAPITRES.length * ETOILES_MAX };
}

/** Texte des étoiles : « ★★☆ ». */
export const texteEtoiles = (n) => '★'.repeat(n) + '☆'.repeat(ETOILES_MAX - n);
