/**
 * Règles paramétrables du Thaayam.
 * Les règles changent selon les familles et les régions : tout ce qui varie
 * est réglable ici, et normaliserRegles() vérifie que la combinaison est jouable.
 */

export const COULEURS = [
  { nom: 'Rouge', code: '#d6453d' },
  { nom: 'Vert', code: '#2e9e5b' },
  { nom: 'Jaune', code: '#e0a800' },
  { nom: 'Bleu', code: '#2f6fd6' },
];

export const TAILLES = [5, 7, 9];

/**
 * Règles par défaut : Thaayam / Dayakattai classique du Tamil Nadu.
 * Plateau en croix (bras de 3 × 4 cases), deux dés longs à faces 0, 1, 2, 3 (0 + 0 = Kaapal),
 * entrée avec un « thaayam » (1), on rejoue avec 1, 5, 6 et 2 + 2 ; 0 + 0 = Kaapal (on passe les dés).
 */
export const REGLES_PAR_DEFAUT = {
  forme: 'croix', // 'croix' (Thaayam kattai) ou 'carre'
  taille: 7, // côté du plateau carré
  nbPions: 4,
  des: {
    type: 'desLongs', // 'desLongs', 'de6' (dé classique de 1 à 6) ou 'cauris' (anciennes parties)
    nbDes: 2,
    faces: [0, 1, 2, 3],
    valeurToutZero: 0, // valeur quand tous les dés longs montrent 0 ; 0 = « Kaapal » : on passe les dés
    nbCauris: 4,
    valeurZero: 8, // valeur quand aucun cauri ne tombe ouvert
  },
  valeursEntree: [1], // « thaayam » : lancer qui fait entrer un pion
  valeursRejouer: [1, 5, 6],
  doublesRejouer: [2], // dés longs : rejouer quand tous les dés montrent cette face (2 + 2)
  rejouerApresCapture: false, // manger un pion ne fait pas rejouer
  cumulLancers: true, // on relance tant qu'on fait 1, 5, 6 ou 2 + 2, puis on joue toutes les valeurs, dans l'ordre voulu
  sortieAvecRejoue: true, // dès qu'un pion est sorti, 5, 6 et 2 + 2 font aussi sortir un pion (le premier : seulement 1)
  passageBloque: true, // un pion adverse sur le chemin bloque le passage (on peut s'arrêter dessus pour le couper, pas sauter par-dessus)
  equipes: false, // à 4 joueurs : 2 contre 2, partenaires face à face (pas de capture ni de blocage entre partenaires)
  bloqueSansCapture: true, // sans capture, le pion s'arrête au bout de son bras après un tour (valeur exacte) au lieu de refaire un tour
  groupeRentreEnsemble: true, // un groupe mangé d'un coup peut rentrer d'un coup avec une valeur qui fait rejouer
  captureAvantInterieur: true, // il faut avoir « coupé » un pion pour entrer à l'intérieur
  arriveeExacte: true,
  sortieObligatoire: true, // avec une valeur d'entrée, s'il reste des pions au centre, on doit en faire sortir un
  unPionParCase: false, // false : on peut empiler ses pions ; un adversaire qui tombe dessus mange tout le groupe
  sens: 'anti-horaire', // sens de l'anneau extérieur
  sensInterieurs: 'inverse', // 'inverse' | 'meme' | 'alterne' (par rapport à l'anneau extérieur)
  refuges: {
    coinsDeuxiemeAnneau: true,
    milieuxInterieurs: false,
  },
};

/**
 * Règles de déplacement toujours appliquées (choix de Kamal) : elles ne sont plus proposées
 * dans les réglages de la partie.
 */
export const REGLES_FIXES = {
  forme: 'croix', // plateau en croix (thaayam kattai) : le plateau carré n'est plus proposé
  rejouerApresCapture: false, // manger un pion ne fait pas rejouer
  cumulLancers: true, // relances cumulées, puis on joue toutes les valeurs
  sortieAvecRejoue: true, // 5, 6, 2 + 2 font aussi sortir un pion quand un pion est déjà dehors
  passageBloque: true, // on ne saute pas par-dessus un pion adverse (même sur une case protégée)
  bloqueSansCapture: true, // sans capture, après un tour, le pion attend au bout de son bras
  captureAvantInterieur: true, // il faut avoir capturé un pion pour monter au centre
  arriveeExacte: true, // il faut tomber pile sur le centre
  sortieObligatoire: true, // avec un 1, tant qu'il reste des pions au centre, on doit en faire sortir un
  unPionParCase: false, // on peut empiler ses pions ; un adversaire qui tombe dessus mange tout le groupe
  groupeRentreEnsemble: true, // un groupe mangé d'un coup rentre d'un coup (avec 1, 5, 6, 2 + 2)
  sens: 'anti-horaire', // sens inverse des aiguilles d'une montre
};

/** Copie des règles avec les règles fixes imposées. */
export function avecReglesFixes(r) {
  return { ...JSON.parse(JSON.stringify(r)), ...REGLES_FIXES };
}

/** Valeurs par défaut proposées quand on change de type de dés. */
export const PRESETS_DES = {
  desLongs: { valeursEntree: [1], valeursRejouer: [1, 5, 6], doublesRejouer: [2] },
  de6: { valeursEntree: [1], valeursRejouer: [1, 5, 6], doublesRejouer: [] }, // dé classique : on rejoue avec 1, 5 et 6
  cauris: { valeursEntree: [1], valeursRejouer: [1, 4, 8], doublesRejouer: [] },
};

/**
 * Le lancer fait-il rejouer ? Par sa valeur totale, ou (dés longs) parce que
 * tous les dés montrent une face de `doublesRejouer` (ex. 2 sur chaque dé).
 */
export function faitRejouer(regles, tirage) {
  if (regles.valeursRejouer.includes(tirage.valeur)) return true;
  const d = tirage.detail || [];
  return regles.des.type === 'desLongs' && d.length > 1 &&
    d.every((f) => f === d[0]) && (regles.doublesRejouer || []).includes(d[0]);
}

/** Nom d'un lancer pour l'affichage : « Kaapal » quand tous les dés longs montrent 0 et que cela vaut 0. */
export function nomLancer(regles, tirage) {
  const d = tirage.detail || [];
  const kaapal = regles.des.type === 'desLongs' && tirage.valeur === 0 && d.length > 0 && d.every((f) => f === 0);
  return kaapal ? 'Kaapal' : String(tirage.valeur);
}

export function copieRegles(r = REGLES_PAR_DEFAUT) {
  return JSON.parse(JSON.stringify(r));
}

/** Toutes les valeurs qu'un lancer peut donner, triées. */
export function valeursPossibles(regles) {
  const d = regles.des;
  const ens = new Set();
  if (d.type === 'cauris') {
    for (let k = 1; k <= d.nbCauris; k++) ens.add(k);
    ens.add(d.valeurZero);
  } else {
    let tirages = [[]];
    for (let i = 0; i < d.nbDes; i++) {
      const suivants = [];
      for (const t of tirages) for (const f of d.faces) suivants.push([...t, f]);
      tirages = suivants;
    }
    tirages.forEach((t) => ens.add(valeurDesLongs(d, t)));
  }
  return [...ens].sort((a, b) => a - b);
}

/** Valeur d'un tirage de dés longs : la somme, sauf si tous montrent 0. */
export function valeurDesLongs(d, faces) {
  return faces.every((f) => f === 0) ? d.valeurToutZero : faces.reduce((a, b) => a + b, 0);
}

/** Lit « 1, 4, 8 » → [1, 4, 8] (entiers, sans doublon). */
export function lireListe(texte) {
  return [
    ...new Set(
      String(texte)
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isInteger(n))
    ),
  ];
}

const borne = (v, min, max, defaut) =>
  Number.isInteger(v) && v >= min && v <= max ? v : defaut;

/**
 * Corrige les valeurs hors limites et renvoie { regles, erreurs }.
 * S'il y a des erreurs, la partie ne doit pas être lancée.
 */
export function normaliserRegles(source) {
  const d0 = REGLES_PAR_DEFAUT;
  const s = source || {};
  const sd = s.des || {};
  const erreurs = [];

  const r = {
    forme: s.forme === 'carre' ? 'carre' : 'croix',
    taille: TAILLES.includes(s.taille) ? s.taille : d0.taille,
    nbPions: borne(s.nbPions, 1, 12, d0.nbPions),
    des: {
      type: ['cauris', 'de6'].includes(sd.type) ? sd.type : 'desLongs',
      nbCauris: borne(sd.nbCauris, 2, 7, d0.des.nbCauris),
      valeurZero: borne(sd.valeurZero, 1, 24, d0.des.valeurZero),
      nbDes: borne(sd.nbDes, 1, 3, d0.des.nbDes),
      valeurToutZero: borne(sd.valeurToutZero, 0, 24, d0.des.valeurToutZero),
      faces: Array.isArray(sd.faces)
        ? [...new Set(sd.faces.filter((f) => Number.isInteger(f) && f >= 0 && f <= 12))]
        : [...d0.des.faces],
    },
    valeursEntree: Array.isArray(s.valeursEntree)
      ? s.valeursEntree.filter((v) => Number.isInteger(v) && v > 0)
      : [...d0.valeursEntree],
    valeursRejouer: Array.isArray(s.valeursRejouer)
      ? s.valeursRejouer.filter((v) => Number.isInteger(v) && v > 0)
      : [...d0.valeursRejouer],
    doublesRejouer: Array.isArray(s.doublesRejouer)
      ? [...new Set(s.doublesRejouer.filter((v) => Number.isInteger(v) && v >= 0))]
      : [...d0.doublesRejouer],
    rejouerApresCapture: s.rejouerApresCapture === true,
    cumulLancers: s.cumulLancers !== false,
    sortieAvecRejoue: s.sortieAvecRejoue !== false,
    passageBloque: s.passageBloque !== false,
    equipes: s.equipes === true,
    bloqueSansCapture: s.bloqueSansCapture !== false,
    groupeRentreEnsemble: s.groupeRentreEnsemble !== false,
    captureAvantInterieur: s.captureAvantInterieur !== false,
    arriveeExacte: s.arriveeExacte !== false,
    sortieObligatoire: s.sortieObligatoire !== false,
    sens: s.sens === 'horaire' ? 'horaire' : 'anti-horaire',
    unPionParCase: typeof s.unPionParCase === 'boolean' ? s.unPionParCase : d0.unPionParCase,
    sensInterieurs: ['inverse', 'meme', 'alterne'].includes(s.sensInterieurs) ? s.sensInterieurs : d0.sensInterieurs,
    refuges: {
      coinsDeuxiemeAnneau: !(s.refuges && s.refuges.coinsDeuxiemeAnneau === false),
      milieuxInterieurs: !!(s.refuges && s.refuges.milieuxInterieurs),
    },
  };

  // Dé classique : un seul dé, faces 1 à 6
  if (r.des.type === 'de6') {
    r.des.nbDes = 1;
    r.des.faces = [1, 2, 3, 4, 5, 6];
  }
  if (r.des.type === 'desLongs' && r.des.faces.length < 2) {
    erreurs.push('Chaque dé long doit avoir au moins 2 faces différentes.');
  }
  const possibles = valeursPossibles(r);
  if (r.valeursEntree.length === 0) {
    erreurs.push("Choisis au moins une valeur qui fait entrer un pion.");
  } else if (!r.valeursEntree.some((v) => possibles.includes(v))) {
    erreurs.push(
      `Aucune valeur d'entrée ne peut sortir avec ces dés (valeurs possibles : ${possibles.join(', ')}).`
    );
  }
  if (possibles.length > 0 && possibles.every((v) => r.valeursRejouer.includes(v))) {
    erreurs.push('Toutes les valeurs font rejouer : le tour ne passerait jamais.');
  }
  if (possibles.every((v) => v === 0)) {
    erreurs.push('Les dés ne peuvent donner que 0 : impossible d’avancer.');
  }
  return { regles: r, erreurs };
}

/** Résumé lisible des règles (une ligne par règle). */
export function resumeRegles(r) {
  const lignes = [];
  const plateau = r.forme === 'croix' ? 'Plateau en croix' : `Plateau carré ${r.taille} × ${r.taille}`;
  lignes.push(`${plateau}, ${r.nbPions} pion${r.nbPions > 1 ? 's' : ''} par joueur`);
  if (r.des.type === 'cauris') {
    lignes.push(`${r.des.nbCauris} cauris ; aucun cauri ouvert = ${r.des.valeurZero}`);
  } else if (r.des.type === 'de6') {
    lignes.push('Un dé classique (faces 1 à 6)');
  } else {
    lignes.push(
      `${r.des.nbDes} dé${r.des.nbDes > 1 ? 's' : ''} long${r.des.nbDes > 1 ? 's' : ''} (faces ${r.des.faces.join(', ')})` +
        (r.des.faces.includes(0)
          ? r.des.valeurToutZero === 0
            ? ' ; tout à 0 = Kaapal : on passe les dés au joueur suivant'
            : ` ; tout à 0 = ${r.des.valeurToutZero}`
          : '')
    );
  }
  lignes.push(`Entrée d'un pion avec : ${r.valeursEntree.join(', ')}`);
  lignes.push(
    `On rejoue avec : ${r.valeursRejouer.length ? r.valeursRejouer.join(', ') : 'aucune valeur'}` +
      (r.des.type === 'desLongs' && r.doublesRejouer.length
        ? `, avec ${r.doublesRejouer.map((f) => `${f} sur chaque dé`).join(' ou ')}`
        : '') +
      (r.rejouerApresCapture ? ', et après une capture' : '')
  );
  if (r.cumulLancers) lignes.push('On relance avec 1, 5, 6 et 2 + 2, puis on joue toutes les valeurs, dans l’ordre voulu ; Kaapal fait tout perdre');
  if (r.sortieAvecRejoue) lignes.push('Le premier pion sort avec 1 ; ensuite 1, 5, 6 et 2 + 2 font sortir un pion (obligatoire tant qu’il en reste au centre)');
  if (r.captureAvantInterieur && r.bloqueSansCapture) lignes.push('Sans avoir coupé, le pion attend au bout de son bras (valeur exacte) ; il ne refait un tour que si aucun autre coup n’est possible');
  if (r.equipes) lignes.push('À 4 joueurs : 2 équipes, partenaires face à face ; on ne mange pas son partenaire et l’équipe gagne quand ses deux joueurs ont fini');
  if (r.passageBloque) lignes.push('On ne saute pas par-dessus un pion adverse : il bloque le passage (on peut s’arrêter dessus pour le couper)');
  lignes.push(r.unPionParCase
    ? 'Un seul pion par case, sauf sur les refuges'
    : 'On peut empiler ses pions ; un adversaire qui tombe sur le groupe le mange en entier');
  if (!r.unPionParCase && r.groupeRentreEnsemble) {
    lignes.push('Un groupe mangé d’un coup peut rentrer d’un coup avec une valeur qui fait rejouer');
  }
  if (r.captureAvantInterieur) lignes.push("Il faut avoir capturé un pion pour entrer à l'intérieur");
  lignes.push(r.arriveeExacte ? 'Il faut tomber pile sur le centre' : 'Pas besoin de tomber pile sur le centre');
  return lignes;
}
