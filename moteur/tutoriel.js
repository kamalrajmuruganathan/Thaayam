/**
 * Tutoriel pour débutants : 7 leçons courtes, une notion chacune, sur une position préparée.
 * Le joueur (place 0, rouge) joue seul : l'ordinateur (vert) ne joue jamais pendant une leçon.
 * Les dés sont imposés (`lancerTutoriel`) pour que chaque leçon montre exactement sa notion.
 * Une leçon est réussie quand `etatLecon` renvoie 'reussi' ; si le tour passe sans réussite : 'rate' (on recommence).
 * Textes : `<cle>Titre`, `<cle>Texte` (avant), `<cle>But` (consigne), `<cle>Fin` (après la réussite).
 */
import { nouvellePartie, geometrie, tirageDepuis } from './partie.js';
import { REGLES_PAR_DEFAUT } from './regles.js';
import { cle } from './plateau.js';

export const MOI = 0;
export const CLE_STOCKAGE = 'thaayam:tutoriel';

/** Partie à 2 joueurs avec `nbPions` pions, pions placés à la main. */
function position(nom, nbPions, mesPions, sesPions, { captures = 0 } = {}) {
  const e = nouvellePartie({ ...REGLES_PAR_DEFAUT, nbPions }, [{ nom: nom || 'Rouge' }, { nom: 'Vert', ordi: 'facile' }]);
  e.joueurs[0].pions = [...mesPions];
  e.joueurs[1].pions = [...sesPions];
  e.joueurs[0].captures = captures;
  e.journal = [];
  e.tutoriel = true;
  return e;
}

/** Indice, sur le chemin de l'adversaire (place 1), de la case qui est à l'indice `i` de mon chemin. */
function memeCase(g, i) {
  const k = cle(g.chemins[MOI][i]);
  return g.chemins[1].findIndex((p, q) => q < g.arrivee && cle(p) === k);
}

/** Première case de mon chemin (à partir de `depuis`) qui n'est pas un refuge et que l'adversaire traverse. */
function caseLibre(g, depuis) {
  for (let i = depuis; i < g.longueurExterieur; i++) {
    if (!g.refuges.has(cle(g.chemins[MOI][i])) && memeCase(g, i) >= 0) return i;
  }
  return -1;
}

const geo = () => geometrie(REGLES_PAR_DEFAUT, 2);
const coupsJoues = (e) => (e.histo || []).filter((h) => /^[pg]/.test(h)).length;
const lancers = (e) => (e.histo || []).filter((h) => /^[dc]/.test(h)).length;

export const LECONS = [
  {
    cle: 'tuDes',
    // Les dés longs : chacun montre 0, 1, 2 ou 3 ; on additionne. Avec 3, aucun pion ne peut sortir.
    depart: (nom) => position(nom, 2, [-1, -1], [-1, -1]),
    des: [[2, 1]],
    reussi: (e) => lancers(e) >= 1,
  },
  {
    cle: 'tuKaapal',
    depart: (nom) => position(nom, 2, [-1, -1], [-1, -1]),
    des: [[0, 0]],
    reussi: (e) => lancers(e) >= 1,
  },
  {
    cle: 'tuSortir',
    // 1 (thaayam) fait sortir le premier pion et fait relancer ; on garde les valeurs, puis on les joue.
    depart: (nom) => position(nom, 2, [-1, -1], [-1, -1]),
    des: [[1, 0], [2, 1]],
    reussi: (e) => coupsJoues(e) >= 2 && e.joueurs[MOI].pions.some((p) => p > 0),
  },
  {
    cle: 'tuRelance',
    // 5, 6 et 2 + 2 font aussi relancer : trois valeurs à jouer, dans l'ordre que l'on veut.
    depart: (nom) => position(nom, 2, [2, 6], [-1, -1]),
    des: [[3, 2], [2, 2], [1, 1]],
    reussi: (e) => coupsJoues(e) >= 3,
  },
  {
    cle: 'tuCouper',
    // Tomber sur un pion adverse le coupe : il retourne au centre.
    depart: (nom) => {
      const g = geo();
      const cible = caseLibre(g, 6);
      return position(nom, 2, [cible - 3, -1], [memeCase(g, cible), -1]);
    },
    des: [[2, 1]],
    reussi: (e) => e.joueurs[MOI].captures >= 1,
  },
  {
    cle: 'tuBloque',
    // Un pion adverse bloque le passage : on ne saute pas par-dessus. L'autre pion doit bouger.
    depart: (nom) => {
      const g = geo();
      const bouchon = caseLibre(g, 9);
      return position(nom, 2, [bouchon - 1, 2], [memeCase(g, bouchon), -1]);
    },
    des: [[2, 1]],
    reussi: (e) => coupsJoues(e) >= 1 && e.joueurs[MOI].pions[1] !== 2,
  },
  {
    cle: 'tuArrivee',
    // Après avoir coupé un pion, on peut entrer à l'intérieur ; il faut la valeur exacte pour arriver au centre.
    depart: (nom) => {
      const g = geo();
      return position(nom, 2, [g.arrivee - 2, g.arrivee], [-1, -1], { captures: 1 });
    },
    des: [[1, 1]],
    reussi: (e) => e.joueurs[MOI].pions.every((p) => p === geo().arrivee),
  },
];

export const NB_LECONS = LECONS.length;

/** État de départ de la leçon n (0 à 6). */
export function departLecon(n, nom) {
  const e = LECONS[n].depart(nom);
  e.lecon = n;
  return e;
}

/** Tirage imposé pour le prochain lancer de la leçon (le dernier se répète si on relance plus que prévu). */
export function lancerTutoriel(etat) {
  const l = LECONS[etat.lecon];
  const d = l.des[Math.min(lancers(etat), l.des.length - 1)];
  return tirageDepuis(etat.regles, d);
}

/** 'reussi', 'rate' (le tour est passé sans réussite) ou 'en_cours'. */
export function etatLecon(etat) {
  const l = LECONS[etat.lecon];
  if (l.reussi(etat)) return 'reussi';
  if (etat.phase === 'fini' || etat.tour !== MOI) return 'rate';
  return 'en_cours';
}

/** Leçons réussies : { faites: [n…] } (stockage local). */
export function normaliserTutoriel(x) {
  const faites = Array.isArray(x && x.faites) ? [...new Set(x.faites.filter((n) => Number.isInteger(n) && n >= 0 && n < NB_LECONS))].sort((a, b) => a - b) : [];
  return { faites };
}
export function noterLecon(tuto, n) {
  const t = normaliserTutoriel(tuto);
  return normaliserTutoriel({ faites: [...t.faites, n] });
}
/** Prochaine leçon à faire (la première non réussie), ou null si tout est fait. */
export function prochaineLecon(tuto) {
  const t = normaliserTutoriel(tuto);
  for (let n = 0; n < NB_LECONS; n++) if (!t.faites.includes(n)) return n;
  return null;
}
