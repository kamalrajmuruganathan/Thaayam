/**
 * Problèmes du jour : chaque jour, 3 positions de jeu (les mêmes pour tout le monde) où un coup est
 * nettement meilleur que les autres. Le joueur doit le trouver ; l'analyse dit pourquoi (moteur/analyse.js).
 * Les positions viennent de parties d'ordinateurs rejouées avec une graine tirée de la date.
 */
import { nouvellePartie, lancer, jouer, coupsPossibles } from './partie.js';
import { REGLES_PAR_DEFAUT } from './regles.js';
import { choisirCoup, noterCoups } from './ia.js';
import { analyserCoup } from './analyse.js';

/** Générateur pseudo-aléatoire reproductible (mulberry32) à partir d'un texte. */
export function rngGraine(texte) {
  let h = 1779033703 ^ String(texte).length;
  for (const ch of String(texte)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Jour local « 2026-12-08 ». */
export function jourDe(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export const NB_PROBLEMES = 3;
const ECART_MIN = 10; // le meilleur coup doit valoir nettement plus que le 2e
const MAX_ESSAIS = 40; // positions examinées au plus par partie

/** Un problème à partir d'une graine : { id, etat, joueur, meilleur } ou null. */
function chercherProbleme(graine) {
  const rng = rngGraine(graine);
  let e = nouvellePartie(REGLES_PAR_DEFAUT, [{ nom: 'Rouge' }, { nom: 'Vert' }]);
  let essais = 0;
  for (let i = 0; i < 4000 && e.phase !== 'fini'; i++) {
    if (e.phase === 'lancer') { e = lancer(e, rng); continue; }
    const coups = coupsPossibles(e);
    // Position intéressante : au moins 3 choix, après le début de partie (examinée une fois sur trois)
    if (i > 30 && coups.length >= 3 && rng() < 0.35 && essais < MAX_ESSAIS) {
      essais++;
      const notes = noterCoups(e).sort((a, b) => b.note - a.note);
      if (notes.length >= 2 && notes[0].note - notes[1].note >= ECART_MIN) {
        return { id: graine, etat: JSON.parse(JSON.stringify(e)), joueur: e.tour, meilleur: notes[0].coup };
      }
    }
    const c = choisirCoup(e, rng, 'normal');
    e = jouer(e, c.pion, !!c.groupe, c.ival);
  }
  return null;
}

/** Les problèmes d'un jour (les mêmes pour tout le monde). */
export function problemesDuJour(jour = jourDe()) {
  const res = [];
  for (let k = 0; res.length < NB_PROBLEMES && k < 30; k++) {
    const p = chercherProbleme(`${jour}#${k}`);
    if (p) res.push({ ...p, numero: res.length + 1 });
  }
  return res;
}

/**
 * Vérifie le coup joué (nouvel état) : { bon, analyse } ; `analyse` = résultat de analyserCoup
 * (clé, perte, meilleur coup, motif) pour expliquer.
 */
export function verifierProbleme(probleme, nouvelEtat) {
  const analyse = analyserCoup(probleme.etat, nouvelEtat);
  if (!analyse) return { bon: false, analyse: null };
  return { bon: analyse.cle === 'anMeilleur' || analyse.perte < 1, analyse };
}

/** Le meilleur coup joué, pour le montrer : nouvel état. */
export const solutionProbleme = (p) => jouer(p.etat, p.meilleur.pion, !!p.meilleur.groupe, p.meilleur.ival);
