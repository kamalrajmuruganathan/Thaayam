/**
 * Déroulement d'une partie. Fonctions pures : chaque action renvoie un nouvel
 * état (objet JSON simple), ce qui permet de le stocker tel quel en ligne.
 *
 * Position d'un pion : -1 = à la maison, 0 = case de départ,
 * dernier indice du chemin = centre (pion arrivé).
 */
import { normaliserRegles, valeursPossibles, valeurDesLongs, faitRejouer, nomLancer, COULEURS } from './regles.js';
import { chemin, cotesPourJoueurs, refuges, cle, cheminCroix, casesCroix, refugesCroix, CROIX, ARCS_RAYONS } from './plateau.js';

const MAX_JOURNAL = 30;

/** Données calculées à partir des règles (pas stockées dans l'état). */
const cache = new Map();
export function geometrie(regles, nbJoueurs) {
  const k = JSON.stringify([regles.forme, regles.taille, regles.sens, regles.sensInterieurs, regles.refuges, nbJoueurs]);
  if (!cache.has(k) && regles.forme === 'croix') {
    const cotes = cotesPourJoueurs(nbJoueurs);
    const chemins = cotes.map((c) => cheminCroix(c, regles.sens));
    cache.set(k, {
      forme: 'croix',
      n: CROIX.n,
      cotes,
      chemins: chemins.map((ch) => ch.cases),
      longueurExterieur: chemins[0].longueurExterieur,
      debutBoucle: chemins[0].debutBoucle,
      arrivee: chemins[0].cases.length - 1,
      refuges: refugesCroix(),
      cases: casesCroix(),
      centre: { r: CROIX.longueurBras, c: CROIX.longueurBras, taille: 3 }, // grand carré central (pazham)
    });
  }
  if (!cache.has(k)) {
    const cotes = cotesPourJoueurs(nbJoueurs);
    const chemins = cotes.map((c) => chemin(regles.taille, c, regles.sens, regles.sensInterieurs));
    const m = (regles.taille - 1) / 2;
    const cases = new Set();
    for (let r = 0; r < regles.taille; r++) for (let c = 0; c < regles.taille; c++) cases.add(`${r},${c}`);
    cache.set(k, {
      forme: 'carre',
      n: regles.taille,
      cases,
      centre: { r: m, c: m, taille: 1 },
      cotes,
      chemins: chemins.map((ch) => ch.cases),
      longueurExterieur: chemins[0].longueurExterieur,
      debutBoucle: chemins[0].debutBoucle,
      arrivee: chemins[0].cases.length - 1,
      refuges: refuges(regles.taille, regles.refuges),
    });
  }
  return cache.get(k);
}

/** joueurs : [{ nom, ordi? }] (2 à 4). ordi = joué par l'ordinateur. */
export function nouvellePartie(reglesSource, joueurs) {
  const { regles, erreurs } = normaliserRegles(reglesSource);
  if (erreurs.length) throw new Error(erreurs[0]);
  if (joueurs.length < 2 || joueurs.length > 4) throw new Error('Il faut de 2 à 4 joueurs.');
  return {
    regles,
    joueurs: joueurs.map((j, i) => ({
      nom: String(j.nom || `Joueur ${i + 1}`).slice(0, 20),
      couleur: COULEURS[i].code,
      pions: Array(regles.nbPions).fill(-1),
      captures: 0,
      groupes: [], // pions mangés ensemble, qui peuvent rentrer ensemble
      ...(j.ordi ? { ordi: ['facile', 'fort', 'expert'].includes(j.ordi) ? j.ordi : 'normal' } : {}),
      ...(j.ordi && ['prudent', 'agressif'].includes(j.style) ? { style: j.style } : {}),
    })),
    tour: 0,
    phase: 'lancer', // 'lancer' | 'deplacer' | 'fini'
    lancer: null, // { valeur, detail }
    dernierLancer: null, // { valeur, detail, joueur }
    dernierCoup: null, // { joueur, pion, depuis, vers }
    gagnant: null,
    numero: 0,
    histo: [], // toutes les actions, pour revoir la partie (voir revoirPartie)
    journal: [`La partie commence. ${joueurs[0].nom || 'Joueur 1'} lance en premier.`],
  };
}

function cloner(etat) {
  return JSON.parse(JSON.stringify(etat));
}

function noter(etat, texte) {
  etat.journal = [...etat.journal, texte].slice(-MAX_JOURNAL);
}

/** Tire les dés. rng() renvoie un nombre dans [0, 1[. */
export function tirerDes(regles, rng = Math.random) {
  const d = regles.des;
  if (d.type === 'cauris') return tirageDepuis(regles, Array.from({ length: d.nbCauris }, () => rng() < 0.5));
  return tirageDepuis(regles, Array.from({ length: d.nbDes }, () => d.faces[Math.floor(rng() * d.faces.length)]));
}

/** Lancer à partir de ce que montrent les dés (faces des dés longs, ou cauris ouverts : true/false). */
export function tirageDepuis(regles, detail) {
  const d = regles.des;
  if (d.type === 'cauris') {
    const nb = detail.filter(Boolean).length;
    return { valeur: nb === 0 ? d.valeurZero : nb, detail: detail.map(Boolean) };
  }
  return { valeur: valeurDesLongs(d, detail), detail: [...detail] };
}

// Historique compact : « d1.0 » (dés longs 1 et 0), « c1010 » (cauris), « p2 » (pion 2), « g2 » (groupe du pion 2).
const noterLancer = (t) => (typeof t.detail[0] === 'boolean' ? `c${t.detail.map((o) => (o ? 1 : 0)).join('')}` : `d${t.detail.join('.')}`);
function lireLancer(regles, a) {
  return tirageDepuis(regles, a[0] === 'c' ? [...a.slice(1)].map((x) => x === '1') : a.slice(1).split('.').map(Number));
}

/**
 * Pour revoir une partie : tous les états successifs, du début à la fin.
 * Renvoie null si la partie n'a pas d'historique (parties créées avant cette fonction).
 */
export function revoirPartie(etat) {
  if (!etat || !Array.isArray(etat.histo)) return null;
  try {
    // Règles telles qu'elles étaient pendant la partie (une partie d'avant la « sortie obligatoire » ne l'avait pas)
    // (règles ajoutées plus tard : absentes = désactivées)
    const regles = { ...etat.regles, sortieObligatoire: etat.regles.sortieObligatoire === true,
      cumulLancers: etat.regles.cumulLancers === true, sortieAvecRejoue: etat.regles.sortieAvecRejoue === true,
      passageBloque: etat.regles.passageBloque === true, bloqueSansCapture: etat.regles.bloqueSansCapture === true };
    let e = nouvellePartie(regles, etat.joueurs.map((j) => ({ nom: j.nom, ordi: j.ordi || false })));
    const etats = [e];
    for (const a of etat.histo) {
      if (a[0] === 'd' || a[0] === 'c') e = lancer(e, undefined, lireLancer(e.regles, a));
    else {
      const [pion, ival] = a.slice(1).split(':');
      e = jouer(e, Number(pion), a[0] === 'g', ival === undefined ? null : Number(ival));
    }
      etats.push(e);
    }
    // Historique incomplet (un joueur avait une ancienne version du jeu) : on ne peut pas revoir la partie
    return e.numero === etat.numero ? etats : null;
  } catch {
    return null;
  }
}

/** Destination d'un pion pour une valeur donnée, ou null si le coup est interdit. */
export function destination(etat, joueur, pion, valeur, tirage = { valeur, detail: [] }) {
  const g = geometrie(etat.regles, etat.joueurs.length);
  const j = etat.joueurs[joueur];
  const p = j.pions[pion];
  if (p === -1) return entreeAutorisee(etat, joueur, tirage) ? 0 : null;
  if (p === g.arrivee || valeur <= 0) return null;
  // Sans capture, le pion n'entre pas à l'intérieur : il attend au bout de son bras (valeur exacte),
  // ou, avec les anciennes règles, il refait un tour de l'anneau extérieur.
  const sansCapture = etat.regles.captureAvantInterieur && j.captures === 0;
  if (sansCapture && etat.regles.bloqueSansCapture) {
    if (p >= g.longueurExterieur || p + valeur > g.longueurExterieur) return null;
  }
  const tourne = sansCapture && !etat.regles.bloqueSansCapture && p < g.longueurExterieur;
  const caseApres = (n) => (tourne && p + n >= g.longueurExterieur
    ? g.debutBoucle + ((p + n - g.debutBoucle) % (g.longueurExterieur - g.debutBoucle)) : p + n);
  let t = caseApres(valeur);
  // Un pion adverse sur une case traversée bloque le passage (on peut seulement s'arrêter sur lui pour le couper).
  if (etat.regles.passageBloque) {
    for (let n = 1; n < valeur; n++) {
      const c = caseApres(n);
      if (c >= g.arrivee) break;
      if (adversaireSur(etat, g, joueur, cle(g.chemins[joueur][c]))) return null;
    }
  }
  if (t > g.arrivee) {
    if (etat.regles.arriveeExacte) return null;
    t = g.arrivee;
  }
  if (
    etat.regles.unPionParCase && t !== g.arrivee &&
    !g.refuges.has(cle(g.chemins[joueur][t])) &&
    j.pions.some((q, i) => i !== pion && q === t)
  ) return null;
  return t;
}

/** Un adversaire de `joueur` a-t-il un pion sur la case k (hors centre) ? */
function adversaireSur(etat, g, joueur, k) {
  return etat.joueurs.some((adv, a) => !allies(etat, a, joueur) && adv.pions.some((q) =>
    q >= 0 && q < g.arrivee && cle(g.chemins[a][q]) === k));
}

/**
 * Ce lancer fait-il sortir un pion du centre ? Toujours avec une valeur d'entrée (1) ; et, quand la règle
 * « sortieAvecRejoue » est active, aussi avec une valeur qui fait rejouer (5, 6, 2 + 2) dès que le joueur
 * a déjà au moins un pion sorti.
 */
export function entreeAutorisee(etat, joueur, tirage) {
  const r = etat.regles;
  if (r.valeursEntree.includes(tirage.valeur)) return true;
  return !!r.sortieAvecRejoue && faitRejouer(r, tirage) && etat.joueurs[joueur].pions.some((p) => p !== -1);
}

/** Pions adverses capturés si `joueur` arrive à l'indice t de son chemin. */
function victimes(etat, joueur, t) {
  const g = geometrie(etat.regles, etat.joueurs.length);
  const k = cle(g.chemins[joueur][t]);
  if (g.refuges.has(k)) return [];
  const res = [];
  etat.joueurs.forEach((adv, a) => {
    if (allies(etat, a, joueur)) return; // on ne mange ni ses pions ni ceux de son partenaire
    adv.pions.forEach((pos, i) => {
      if (pos >= 0 && pos < g.arrivee && cle(g.chemins[a][pos]) === k) res.push({ joueur: a, pion: i });
    });
  });
  return res;
}

/** Coups possibles pour le joueur dont c'est le tour (après le lancer). */
export function coupsPossibles(etat) {
  if (etat.phase !== 'deplacer') return [];
  if (Array.isArray(etat.reserve)) {
    // Cumul des lancers : chaque valeur mise de côté peut servir, dans l'ordre que le joueur veut.
    // Deux lancers identiques donnent les mêmes coups : on ne garde que le premier.
    const res = [];
    const vus = new Set();
    etat.reserve.forEach((t, ival) => {
      const k = JSON.stringify(t);
      if (vus.has(k)) return;
      vus.add(k);
      coupsPourTirage(etat, t).forEach((c) => res.push({ ...c, ival, valeur: t.valeur }));
    });
    return res;
  }
  if (!etat.lancer) return [];
  return coupsPourTirage(etat, etat.lancer);
}

/** Coups possibles pour un lancer donné. */
function coupsPourTirage(etat, tirage) {
  const j = etat.joueurs[etat.tour];
  const coups = [];
  let maisonVue = false;
  j.pions.forEach((p, i) => {
    if (p === -1) {
      if (maisonVue) return; // un seul coup « entrer un pion » suffit
      maisonVue = true;
    }
    const vers = destination(etat, etat.tour, i, tirage.valeur, tirage);
    if (vers !== null) coups.push({ pion: i, depuis: p, vers, captures: victimes(etat, etat.tour, vers) });
  });
  // Un groupe mangé d'un coup rentre d'un coup avec une valeur qui fait rejouer.
  const r = etat.regles;
  if (r.groupeRentreEnsemble && !r.unPionParCase && faitRejouer(r, tirage)) {
    (j.groupes || []).forEach((gr) => {
      if (gr.length < 2 || !gr.every((i) => j.pions[i] === -1)) return;
      coups.push({ pion: gr[0], depuis: -1, vers: 0, captures: victimes(etat, etat.tour, 0), groupe: [...gr] });
    });
  }
  // Sans capture, les pions qui attendent au bout du bras repartent pour un nouveau tour si aucun autre coup n'est possible.
  if (!coups.length && r.captureAvantInterieur && r.bloqueSansCapture && j.captures === 0) {
    const g = geometrie(r, etat.joueurs.length);
    j.pions.forEach((p, i) => {
      if (p !== g.longueurExterieur) return;
      const vers = g.debutBoucle + tirage.valeur;
      if (tirage.valeur <= 0 || vers >= g.longueurExterieur) return;
      if (r.passageBloque) {
        for (let c = g.debutBoucle + 1; c < vers; c++) if (adversaireSur(etat, g, etat.tour, cle(g.chemins[etat.tour][c]))) return;
      }
      coups.push({ pion: i, depuis: p, vers, captures: victimes(etat, etat.tour, vers), nouveauTour: true });
    });
  }
  // Sortie obligatoire : si ce lancer peut faire sortir un pion du centre, on ne peut pas avancer un autre pion à la place.
  // (Sans règle « sortieAvecRejoue », rentrer un groupe mangé avec 5, 6 ou 2 + 2 reste un choix.)
  if (r.sortieObligatoire && coups.some((c) => c.depuis === -1 && !c.groupe)) return coups.filter((c) => c.depuis === -1);
  return coups;
}

function retirerDesGroupes(groupes = [], pions) {
  return groupes.map((gr) => gr.filter((i) => !pions.includes(i))).filter((gr) => gr.length >= 2);
}

// ---------------------------------------------------------------- jeu par équipes (2 contre 2)
/** Partenaire de `joueur` (en face) quand on joue par équipes à 4, sinon null. */
export function partenaire(etat, joueur) {
  return etat.regles && etat.regles.equipes && etat.joueurs.length === 4 ? (joueur + 2) % 4 : null;
}
/** a et b sont-ils dans le même camp (le même joueur, ou partenaires) ? */
export const allies = (etat, a, b) => a === b || partenaire(etat, a) === b;
/** Le joueur a-t-il gagné (seul, ou avec son équipe) ? */
export const aGagne = (etat, joueur) => !!etat && etat.phase === 'fini' && etat.gagnant != null && allies(etat, etat.gagnant, joueur);
/** Tous les pions de ce joueur sont-ils arrivés ? */
function aFini(etat, joueur) {
  const g = geometrie(etat.regles, etat.joueurs.length);
  return etat.joueurs[joueur].pions.every((p) => p === g.arrivee);
}

function joueurSuivant(etat) {
  // Par équipes, un joueur qui a fini ne joue plus : on passe au suivant
  let suivant = (etat.tour + 1) % etat.joueurs.length;
  for (let n = 0; n < etat.joueurs.length && aFini(etat, suivant); n++) suivant = (suivant + 1) % etat.joueurs.length;
  etat.tour = suivant;
  etat.phase = 'lancer';
  etat.lancer = null;
  if (etat.regles.cumulLancers) etat.reserve = null;
}

/** Action « lancer les dés ». */
export function lancer(etat0, rng = Math.random, tirage = null) {
  if (etat0.phase !== 'lancer') throw new Error("Ce n'est pas le moment de lancer.");
  const etat = cloner(etat0);
  const t = tirage || tirerDes(etat.regles, rng);
  const nom = etat.joueurs[etat.tour].nom;
  const fait = nomLancer(etat.regles, t);
  etat.numero += 1;
  if (Array.isArray(etat.histo)) etat.histo.push(noterLancer(t));
  etat.dernierLancer = { ...t, joueur: etat.tour };
  if (etat.regles.cumulLancers) {
    // On relance tant que le lancer fait rejouer ; on garde toutes les valeurs, puis on les joue.
    if (fait === 'Kaapal' || t.valeur <= 0) {
      noter(etat, `${nom} fait Kaapal : les dés passent au joueur suivant.`); // les valeurs gardées sont perdues
      joueurSuivant(etat);
      return etat;
    }
    etat.reserve = [...(Array.isArray(etat.reserve) ? etat.reserve : []), t];
    noter(etat, `${nom} fait ${fait}.`);
    if (faitRejouer(etat.regles, t)) {
      etat.lancer = null;
      noter(etat, `${nom} rejoue.`);
      return etat;
    }
    etat.phase = 'deplacer';
    etat.lancer = t;
    if (coupsPossibles(etat).length === 0) {
      noter(etat, `${nom} ne peut pas utiliser ses lancers.`);
      joueurSuivant(etat);
    }
    return etat;
  }
  etat.lancer = t;
  etat.phase = 'deplacer';
  if (coupsPossibles(etat).length === 0) {
    if (faitRejouer(etat.regles, t)) {
      noter(etat, `${nom} fait ${fait} : aucun pion ne peut bouger, mais ${nom} rejoue.`);
      etat.phase = 'lancer';
      etat.lancer = null;
    } else {
      noter(etat, fait === 'Kaapal'
        ? `${nom} fait Kaapal : les dés passent au joueur suivant.`
        : `${nom} fait ${fait} : aucun pion ne peut bouger.`);
      joueurSuivant(etat);
    }
  } else {
    noter(etat, `${nom} fait ${fait}.`);
  }
  return etat;
}

/**
 * Action « déplacer le pion n° pion » avec le dernier lancer.
 * groupe = true : faire entrer d'un coup le groupe mangé dont fait partie ce pion.
 */
export function jouer(etat0, pion, groupe = false, ival = null) {
  // ival : quelle valeur mise de côté utiliser (cumul des lancers) ; par défaut la première qui convient
  const coups = coupsPossibles(etat0).filter((c) => !!c.groupe === !!groupe && (ival == null || c.ival === ival));
  const coup = coups.find((c) => c.pion === pion || (c.groupe || []).includes(pion)) ||
    (!groupe && etat0.joueurs[etat0.tour].pions[pion] === -1 && coups.find((c) => c.depuis === -1));
  if (!coup) throw new Error('Ce pion ne peut pas bouger.');
  const etat = cloner(etat0);
  const g = geometrie(etat.regles, etat.joueurs.length);
  const j = etat.joueurs[etat.tour];
  const bouges = coup.groupe || [coup.pion];
  bouges.forEach((i) => { j.pions[i] = coup.vers; });
  if (coup.depuis === -1) j.groupes = retirerDesGroupes(j.groupes, bouges);
  etat.dernierCoup = { joueur: etat.tour, pion: coup.pion, depuis: coup.depuis, vers: coup.vers,
    ...(coup.groupe ? { groupe: coup.groupe } : {}) };
  coup.captures.forEach((v) => {
    etat.joueurs[v.joueur].pions[v.pion] = -1;
  });
  // Les pions d'un même joueur mangés d'un coup forment un groupe.
  etat.joueurs.forEach((adv, a) => {
    const manges = coup.captures.filter((v) => v.joueur === a).map((v) => v.pion);
    if (manges.length < 2) return;
    adv.groupes = [...retirerDesGroupes(adv.groupes, manges), manges];
  });
  j.captures += coup.captures.length;
  etat.numero += 1;
  if (Array.isArray(etat.histo)) etat.histo.push(`${groupe ? 'g' : 'p'}${pion}${coup.ival != null ? `:${coup.ival}` : ''}`);

  if (coup.groupe) noter(etat, `${j.nom} fait entrer ${coup.groupe.length} pions d'un coup.`);
  else if (coup.depuis === -1) noter(etat, `${j.nom} fait entrer un pion.`);
  else if (coup.vers === g.arrivee) noter(etat, `${j.nom} amène un pion au centre !`);
  if (coup.captures.length) {
    const noms = [...new Set(coup.captures.map((v) => etat.joueurs[v.joueur].nom))].join(' et ');
    const n = coup.captures.length;
    noter(etat, `${j.nom} capture ${n} pion${n > 1 ? 's' : ''} de ${noms} !`);
  }

  if (j.pions.every((p) => p === g.arrivee)) {
    const part = partenaire(etat, etat.tour);
    if (part !== null && !aFini(etat, part)) {
      // Par équipes : il faut que le partenaire finisse aussi
      noter(etat, `${j.nom} a fini ! Son équipe continue.`);
      if (Array.isArray(etat.reserve)) etat.reserve = null;
      delete etat.rejoueApres;
      joueurSuivant(etat);
      return etat;
    }
    etat.phase = 'fini';
    etat.gagnant = etat.tour;
    etat.lancer = null;
    if (Array.isArray(etat.reserve)) etat.reserve = null;
    if (part !== null) noter(etat, `${j.nom} et ${etat.joueurs[part].nom} ont gagné la partie !`);
    else noter(etat, `${j.nom} a gagné la partie !`);
    return etat;
  }
  if (Array.isArray(etat.reserve)) {
    // Cumul des lancers : la valeur utilisée est retirée ; on continue avec les autres
    etat.reserve.splice(coup.ival, 1);
    if (coup.captures.length > 0 && etat.regles.rejouerApresCapture) etat.rejoueApres = true;
    if (etat.reserve.length) {
      etat.lancer = etat.reserve[0];
      if (coupsPossibles(etat).length) return etat;
      noter(etat, `${j.nom} ne peut pas utiliser ses autres lancers.`);
    }
    if (etat.rejoueApres) {
      delete etat.rejoueApres;
      etat.phase = 'lancer';
      etat.lancer = null;
      etat.reserve = null;
      noter(etat, `${j.nom} rejoue.`);
    } else {
      joueurSuivant(etat);
    }
    return etat;
  }
  const rejoue =
    faitRejouer(etat.regles, etat.lancer) || (coup.captures.length > 0 && etat.regles.rejouerApresCapture);
  if (rejoue) {
    etat.phase = 'lancer';
    etat.lancer = null;
    noter(etat, `${j.nom} rejoue.`);
  } else {
    joueurSuivant(etat);
  }
  return etat;
}

/**
 * Pour l'affichage : zone d'une case « r,c » sur un dessin où chaque case
 * mesure S. Le centre du plateau en croix est un grand carré de 3 × 3 cases.
 */
export function zoneCase(g, S) {
  const cleCentre = cle(g.chemins[0][g.arrivee]);
  return (k) => {
    if (k === cleCentre && g.centre.taille > 1) {
      return { x: g.centre.c * S, y: g.centre.r * S, w: g.centre.taille * S };
    }
    const [r, c] = k.split(',').map(Number);
    return { x: c * S, y: r * S, w: S };
  };
}

/**
 * Pour l'animation : positions successives d'un pion qui va de `depuis` à `vers`
 * (sans la position de départ). Gère le retour au début de l'anneau extérieur
 * quand le pion refait un tour faute de capture.
 */
export function etapesCoup(g, depuis, vers) {
  if (depuis < 0 || vers === depuis) return [vers];
  const res = [];
  // Nouveau tour depuis le bout du bras (même case que debutBoucle)
  let p = vers < depuis && depuis === g.longueurExterieur ? g.debutBoucle : depuis;
  for (let garde = 0; p !== vers && garde < 200; garde++) {
    p += 1;
    if (vers < depuis && p >= g.longueurExterieur) p = g.debutBoucle;
    if (p > g.arrivee) p = vers;
    res.push(p);
  }
  return res;
}

/**
 * Pour l'affichage du plateau en croix : 3 arcs (chemins SVG) à chacun des
 * 4 coins du grand centre, là où le pion passe d'un bras au suivant.
 */
export function arcsCroix(g, S, rayons = ARCS_RAYONS) {
  const { r: r0, c: c0, taille: t } = g.centre;
  const coins = [[c0, r0, -1, -1], [c0 + t, r0, 1, -1], [c0, r0 + t, -1, 1], [c0 + t, r0 + t, 1, 1]];
  const arcs = [];
  coins.forEach(([cx, cy, dx, dy]) => {
    rayons.forEach((k) => {
      const R = k * S;
      const x = cx * S;
      const y = cy * S;
      arcs.push(`M${x + dx * R} ${y}A${R} ${R} 0 0 ${dx * dy > 0 ? 1 : 0} ${x} ${y + dy * R}`);
    });
  });
  return arcs;
}

/**
 * Pour l'affichage (plateau en croix) : les pions à la maison et les pions
 * arrivés sont dessinés dans le grand centre, dans le triangle tourné vers le
 * bras de leur joueur. Renvoie [{ joueur, pion, cx, cy, r, arrive }].
 */
export function pionsAuCentre(g, etat, S) {
  if (g.forme !== 'croix') return [];
  const { r: r0, c: c0, taille: t } = g.centre;
  const C = [(c0 + t / 2) * S, (r0 + t / 2) * S];
  const res = [];
  etat.joueurs.forEach((j, a) => {
    const liste = [];
    j.pions.forEach((pos, i) => { if (pos === -1) liste.push({ pion: i, arrive: false }); });
    j.pions.forEach((pos, i) => { if (pos === g.arrivee) liste.push({ pion: i, arrive: true }); });
    if (!liste.length) return;
    // Direction du centre vers la case d'entrée du joueur, et direction perpendiculaire
    const [er, ec] = g.chemins[a][0];
    let dx = (ec + 0.5) * S - C[0], dy = (er + 0.5) * S - C[1];
    const L = Math.hypot(dx, dy);
    dx /= L; dy /= L;
    const px = -dy, py = dx;
    const demi = (t / 2) * S; // distance du centre au bord du grand carré
    const essai = (rayon) => {
      const pas = rayon * 2.3;
      const rangs = [0.8, 0.53, 0.27].map((f) => ({ d: f * demi, n: Math.floor((2 * f * demi * 0.85) / pas) }));
      return { rayon, pas, rangs, place: rangs.reduce((s, x) => s + x.n, 0) };
    };
    const choix = [0.2, 0.14, 0.1].map((k) => essai(k * S)).find((e) => e.place >= liste.length) || essai(0.08 * S);
    let k = 0;
    for (const { d, n } of choix.rangs) {
      const dansRang = Math.min(n, liste.length - k);
      for (let m = 0; m < dansRang; m++, k++) {
        const decal = (m - (dansRang - 1) / 2) * choix.pas;
        res.push({ joueur: a, pion: liste[k].pion, arrive: liste[k].arrive, r: choix.rayon,
          cx: C[0] + dx * d + px * decal, cy: C[1] + dy * d + py * decal });
      }
      if (k >= liste.length) break;
    }
  });
  return res;
}

/** Pour l'affichage : pions groupés par case « r,c ». */
export function pionsParCase(etat) {
  const g = geometrie(etat.regles, etat.joueurs.length);
  const cases = new Map();
  etat.joueurs.forEach((j, a) =>
    j.pions.forEach((pos, i) => {
      if (pos < 0) return;
      const k = cle(g.chemins[a][pos]);
      if (!cases.has(k)) cases.set(k, []);
      cases.get(k).push({ joueur: a, pion: i });
    })
  );
  return cases;
}

export { valeursPossibles };

/**
 * Pour l'affichage : angle (en degrés, multiple de 90) dont il faut tourner le plateau
 * pour que le bras du joueur `place` soit en bas, face à lui.
 */
export function angleVue(g, place) {
  if (place == null || !g.chemins[place]) return 0;
  const [r, c] = g.chemins[place][0];
  const { r: r0, c: c0, taille } = g.centre;
  const dx = c + 0.5 - (c0 + taille / 2);
  const dy = r + 0.5 - (r0 + taille / 2);
  const a = (90 - (Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  return (Math.round(a / 90) * 90) % 360;
}
