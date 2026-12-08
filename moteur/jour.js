/**
 * Partie du jour : contre l'ordinateur (niveau normal), avec les mêmes dés pour tout le monde ce jour-là.
 * Le n-ième lancer de chaque joueur est tiré avec la graine « jour|place|n », et l'ordinateur choisit ses coups
 * avec une graine fixe : seules les décisions du joueur font la différence. Score : victoire, puis le moins de
 * lancers possible. Seul le premier essai du jour compte (les suivants sont de l'entraînement).
 */
import { nouvellePartie, lancer, tirerDes } from './partie.js';
import { REGLES_PAR_DEFAUT } from './regles.js';
import { choisirCoup } from './ia.js';
import { rngGraine, jourDe } from './problemes.js';

export { jourDe };

/** Nouvelle partie du jour. nom : pseudo du joueur (place 0). */
export function nouvellePartieDuJour(nom, jour = jourDe()) {
  const e = nouvellePartie(REGLES_PAR_DEFAUT, [{ nom: nom || 'Rouge' }, { nom: 'Ordi vert', ordi: 'normal' }]);
  e.partieDuJour = jour;
  e.lancersJour = [0, 0];
  return e;
}

/** Lancer avec les dés du jour (le même tirage pour tout le monde au même numéro de lancer). */
export function lancerDuJour(etat) {
  const n = (etat.lancersJour && etat.lancersJour[etat.tour]) || 0;
  const tirage = tirerDes(etat.regles, rngGraine(`${etat.partieDuJour}|${etat.tour}|${n}`));
  const e = lancer(etat, undefined, tirage);
  e.lancersJour = [...(etat.lancersJour || [0, 0])];
  e.lancersJour[etat.tour] = n + 1;
  return e;
}

/** Coup de l'ordinateur, toujours le même dans la même position. */
export const coupOrdiDuJour = (etat) => choisirCoup(etat, rngGraine(`${etat.partieDuJour}|coup|${etat.numero}`), 'normal');

/** Résultat d'une partie du jour terminée : { gagne, lancers } (lancers du joueur). */
export function resultatDuJour(etat) {
  if (!etat || etat.phase !== 'fini' || !etat.partieDuJour) return null;
  return { gagne: etat.gagnant === 0, lancers: (etat.lancersJour && etat.lancersJour[0]) || 0 };
}

/** Tri du classement du jour : victoires d'abord, avec le moins de lancers ; rang partagé en cas d'égalité. */
export function trierJour(liste) {
  const tries = [...(liste || [])].sort((a, b) => (b.gagne - a.gagne) || (a.gagne ? a.lancers - b.lancers : b.lancers - a.lancers)
    || String(a.pseudo).localeCompare(String(b.pseudo)));
  tries.forEach((x, i) => {
    const p = tries[i - 1];
    x.rang = p && p.gagne === x.gagne && p.lancers === x.lancers ? p.rang : i + 1;
  });
  return tries;
}
