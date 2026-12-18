import {
  REGLES_PAR_DEFAUT, PRESETS_DES, TAILLES, COULEURS,
  copieRegles, normaliserRegles, valeursPossibles, lireListe, resumeRegles, nomLancer, avecReglesFixes,
} from './moteur/regles.js';
import { nouvellePartie, lancer, jouer, coupsPossibles, geometrie, partenaire, aGagne, pionsParCase, pionsAuCentre, zoneCase, etapesCoup, arcsCroix, revoirPartie, angleVue } from './moteur/partie.js';
import { cle } from './moteur/plateau.js';
import { choisirCoup } from './moteur/ia.js';
import { analyserCoup, resumerAnalyse } from './moteur/analyse.js';
import { problemesDuJour, verifierProbleme, jourDe } from './moteur/problemes.js';
import { stylesPions, styleValide, decorPion } from './moteur/styles.js';
import { nouvellePartieDuJour, lancerDuJour, coupOrdiDuJour, resultatDuJour, trierJour } from './moteur/jour.js';
import { CHAPITRES, nouvellePartieCampagne, noterCampagne, etatCampagne, texteEtoiles } from './moteur/campagne.js';
import { saisonDe, saisonVoisine, partiesSaison, joursRestants, badgeSaison, normaliserSaison, SAISON_DEBUT } from './moteur/saisons.js';
import { LECONS, NB_LECONS, departLecon, lancerTutoriel, etatLecon, normaliserTutoriel, noterLecon, prochaineLecon, CLE_STOCKAGE as CLE_TUTO } from './moteur/tutoriel.js';
import { sons, sonActif, basculerSon, vibrationsActives, basculerVibrations, vibrer } from './sons.js';
import { creerAppel, appelsPossibles } from './appel.js';
import { nouvellePartieGuidee, lancerGuide, conseilGuide } from './moteur/guide.js';
import { niveauJoueur, trierClassement } from './moteur/classement.js';
import { creerEnLigne, REACTIONS } from './moteur/en-ligne.js';
import { noterFin, resumeStats, normaliserStats, statsVides } from './moteur/stats.js';
import {
  noterPartie, noterAnalyse, noterProbleme, normaliserProgression, niveauDe, rangDe, etatDefis, TROPHEES,
} from './moteur/progression.js';
import { themePlateau, themeValide, THEMES } from './moteur/themes.js';
import {
  LANGUES, traducteur, traduireJournal, traduireErreur, traduireNom, traduireReaction,
  resumeReglesTraduit, resumeStatsTraduit,
} from './moteur/i18n.js';
import { SUPABASE_URL, SUPABASE_CLE_PUBLIQUE } from './config.js';

const $ = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';

// ---------------------------------------------------------------- stockage
const memoire = {
  lire(k) { try { return localStorage.getItem(k); } catch { return null; } },
  ecrire(k, v) { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } },
};

// ---------------------------------------------------------------- langue
function langueChoisie() {
  const l = memoire.lire('thaayam:langue');
  if (LANGUES.some((x) => x.code === l)) return l;
  const nav = (navigator.language || 'fr').slice(0, 2);
  return LANGUES.some((x) => x.code === nav) ? nav : 'fr';
}
let t = traducteur(langueChoisie());
const nomAffiche = (nom) => traduireNom(nom, t);
/** Met à jour tous les textes de la page (attributs data-i18n) et l'écran en cours. */
function appliquerLangue() {
  const code = langueChoisie();
  t = traducteur(code);
  document.documentElement.lang = code;
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((e) => { e.placeholder = t(e.dataset.i18nPlaceholder); });
  document.querySelectorAll('#choix-langue button').forEach((b) => b.classList.toggle('actif', b.dataset.langue === code));
  if (typeof majBoutonSon === 'function') majBoutonSon();
  if (typeof majBoutonVibr === 'function') majBoutonVibr();
  if (typeof majNotifs === 'function') majNotifs();
  if (typeof majBoutonTrajet === 'function') majBoutonTrajet();
  document.querySelectorAll('[data-reaction]').forEach((b) => { b.textContent = traduireReaction(b.dataset.reaction, t); });
}
LANGUES.forEach(({ code, nom }) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.langue = code;
  b.textContent = nom;
  b.lang = code;
  b.addEventListener('click', () => {
    memoire.ecrire('thaayam:langue', code);
    appliquerLangue();
    // Redessiner l'écran visible dans la nouvelle langue
    if (!$('ecran-accueil').hidden) afficherAccueil();
    if (!$('ecran-revoir').hidden) dessinerRevoir();
    reabonnerLangue();
    if (!$('ecran-reglages').hidden) ouvrirReglages(modeReglages);
    if (session && !$('ecran-salon').hidden) afficherPartieEnLigne();
    if (session && session.etat && !$('ecran-jeu').hidden) dessinerJeu();
    if (session && session.mode === 'ligne') { dessinerAppel(); redessinerMessages(); }
  });
  $('choix-langue').append(b);
});

// ---------------------------------------------------------------- thème (Cristal, Temple, Nuit ou Bois)
const COULEUR_BARRE = { cristal: '#05080c', temple: '#3b2f22', nuit: '#07030f', bois: '#7a3e12' };
function themeChoisi() {
  return themeValide(memoire.lire('thaayam:theme'));
}
function appliquerTheme() {
  document.documentElement.dataset.skin = themeChoisi();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', COULEUR_BARRE[themeChoisi()] || '#7a3e12');
  document.querySelectorAll('[data-theme-choix]').forEach((b) => b.classList.toggle('actif', b.dataset.themeChoix === themeChoisi()));
}
THEMES.forEach(({ code, icone }) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.themeChoix = code;
  b.append(`${icone} `);
  const nom = document.createElement('span');
  nom.dataset.i18n = code;
  b.append(nom);
  b.addEventListener('click', () => {
    memoire.ecrire('thaayam:theme', code);
    appliquerTheme();
    if (session && session.etat && !$('ecran-jeu').hidden) dessinerJeu();
  });
  $('choix-theme').append(b);
});
appliquerTheme();
const stockageAsync = {
  lire: async (k) => memoire.lire(k),
  ecrire: async (k, v) => memoire.ecrire(k, v),
};

let enLigne = null;
async function obtenirEnLigne() {
  if (!enLigne) {
    let createClient;
    try {
      ({ createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'));
    } catch {
      throw new Error(t('errInternet'));
    }
    const client = createClient(SUPABASE_URL, SUPABASE_CLE_PUBLIQUE, { auth: { persistSession: false } });
    enLigne = creerEnLigne(client, stockageAsync);
  }
  return enLigne;
}

// ---------------------------------------------------------------- navigation
function aller(nom) {
  document.querySelectorAll('.ecran').forEach((e) => { e.hidden = e.id !== `ecran-${nom}`; });
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-aller]').forEach((b) =>
  b.addEventListener('click', () => { arreterSuivi(); aller(b.dataset.aller); afficherAccueil(); })
);

function pseudo() {
  const v = $('pseudo').value.trim();
  memoire.ecrire('thaayam:pseudo', v);
  return v;
}
function message(id, texte, erreur = false) {
  const el = $(id);
  el.textContent = texte || '';
  el.classList.toggle('erreur', !!erreur);
}

// ---------------------------------------------------------------- accueil
function afficherAccueil() {
  const params = new URLSearchParams(location.search);
  if (params.get('code')) $('code-rejoindre').value = params.get('code').toUpperCase();
  $('hors-ligne').hidden = navigator.onLine !== false;
  afficherMesParties();
  afficherProgressionAccueil();
  afficherJour();
  afficherMesTournois();
  afficherCampagneAccueil();
  afficherTutorielAccueil();
  afficherSaisonAccueil();
  $('btn-reprendre').hidden = !partieLocaleGardee();
  afficherStats();
  afficherReplays();
  afficherSocial();
  majNotifs();
}
window.addEventListener('online', () => { if (!$('ecran-accueil').hidden) afficherAccueil(); });
window.addEventListener('offline', () => { $('hors-ligne').hidden = false; });

// ---------------------------------------------------------------- statistiques
function lireStats() {
  try { return normaliserStats(JSON.parse(memoire.lire('thaayam:stats') || 'null')); } catch { return statsVides(); }
}
function afficherStats() {
  const lignes = resumeStatsTraduit(lireStats(), t);
  $('mes-stats').hidden = lignes.length === 0;
  $('liste-stats').innerHTML = '';
  lignes.forEach((l) => $('liste-stats').append(el('li', {}, l)));
}
$('btn-stats-zero').addEventListener('click', () => {
  if (!window.confirm(t('statsZeroConfirmer'))) return;
  memoire.ecrire('thaayam:stats', JSON.stringify(statsVides()));
  afficherStats();
});
/** Compte la partie une seule fois, quand elle se termine (et la garde pour la revoir). */
function noterStats(etat) {
  if (!session || etat.phase !== 'fini' || session.statsNotees === etat) return;
  session.statsNotees = etat;
  if (session.spectateur) return; // on regardait la partie d'un ami : rien à compter
  if (session.mode === 'tuto') return; // leçon du tutoriel : rien à compter
  garderReplay(etat);
  const infos = session.mode === 'ligne'
    ? { mode: 'ligne', place: session.place, code: session.partie.code } : { mode: 'local' };
  const s = noterFin(lireStats(), etat, infos);
  memoire.ecrire('thaayam:stats', JSON.stringify(s));
  // Progression : XP, cote, trophées, défis
  const r = noterPartie(lireProgression(), etat, infos);
  memoire.ecrire('thaayam:progression', JSON.stringify(r.progression));
  montrerGain(r.gain);
  // Mode histoire : étoiles du chapitre, chapitre suivant débloqué
  if (etat.campagne) {
    const rc = noterCampagne(lireCampagne(), etat);
    memoire.ecrire('thaayam:campagne', JSON.stringify(rc.campagne));
    const zone = $('gain-partie');
    zone.append(el('div', { class: 'gain-plus' }, rc.gagne ? t('cpResultat', { etoiles: texteEtoiles(rc.etoiles) }) : t('cpPerdu')));
    if (rc.debloque) zone.append(el('div', { class: 'gain-plus' }, t('cpDebloque', { nom: t(`${rc.debloque}Nom`) })));
    const suivant = CHAPITRES[CHAPITRES.findIndex((c) => c.cle === etat.campagne) + 1];
    if (rc.gagne && suivant) {
      const b = el('button', { class: 'principal' }, `${t('cpSuivant')} : ${t(`${suivant.cle}Nom`)}`);
      b.addEventListener('click', () => jouerChapitre(suivant.cle));
      zone.append(b);
    }
    zone.hidden = false;
  }
  // Partie du jour : résultat du premier essai, envoyé au classement entre amis
  const rj = resultatDuJour(etat);
  if (rj) {
    const s = lireJour();
    const officiel = !etat.entrainement && s.jour === etat.partieDuJour && !s.resultat;
    if (officiel) {
      memoire.ecrire('thaayam:jour', JSON.stringify({ ...s, resultat: rj }));
      obtenirEnLigne().then((api) => api.noterJour(etat.partieDuJour, rj.gagne, rj.lancers)).catch(() => {});
    }
    const zone = $('gain-partie');
    zone.append(el('div', { class: 'gain-plus' }, `${t('jrTitre')} : ${texteResultatJour(rj)}${officiel ? '' : ` (${t('jrEntrainementCourt')})`}`));
    zone.hidden = false;
  }
}

// ---------------------------------------------------------------- tournoi entre amis
let tournoi = null; // état du tournoi affiché
let minuteurTournoi = null;
const nomTour = (taille, tour) => {
  const restants = Math.log2(taille) - tour + 1;
  return restants === 1 ? t('trFinale') : restants === 2 ? t('trDemi') : t('trQuarts');
};
const etatTournoi = (statut) => t(statut === 'inscription' ? 'trEtatInscription' : statut === 'fini' ? 'trEtatFini' : 'trEtatEnCours');
async function afficherMesTournois() {
  const zone = $('mes-tournois');
  try {
    const liste = await (await obtenirEnLigne()).mesTournois();
    zone.replaceChildren(...(liste.length ? [el('p', { class: 'attenue petit' }, t('trMes'))] : []), ...liste.map((x) => {
      const b = el('button', {}, el('span', { class: 'code-partie' }, x.code), ' ', el('span', { class: 'petit' }, `${etatTournoi(x.statut)} · ${x.joueurs}/${x.taille}`));
      b.addEventListener('click', () => ouvrirTournoi(x.code));
      return b;
    }));
  } catch { zone.replaceChildren(); }
}
async function ouvrirTournoi(code) {
  try {
    tournoi = await (await obtenirEnLigne()).tournoiEtat(code);
    aller('tournoi');
    dessinerTournoi();
    clearInterval(minuteurTournoi);
    minuteurTournoi = setInterval(() => { if ($('ecran-tournoi').hidden) clearInterval(minuteurTournoi); else rafraichirTournoi(); }, 10000);
  } catch (e) {
    message('message-tournoi', traduireErreur(e.message, t), true);
  }
}
async function rafraichirTournoi() {
  if (!tournoi) return;
  try { tournoi = await (await obtenirEnLigne()).tournoiEtat(tournoi.code); dessinerTournoi(); } catch { /* hors ligne */ }
}
function dessinerTournoi() {
  const x = tournoi;
  $('tournoi-code').textContent = t('trCode', { code: x.code });
  $('tournoi-gagnant').hidden = !x.gagnant;
  $('tournoi-gagnant').textContent = x.gagnant ? t('trGagnant', { nom: x.gagnant }) : '';
  $('tournoi-joueurs-titre').textContent = t('trJoueurs', { n: x.joueurs.length, t: x.taille });
  $('tournoi-joueurs').replaceChildren(...x.joueurs.map((j) => el('li', { class: j.moi ? 'moi' : '' }, j.pseudo + (j.moi ? t('toi') : ''))));
  const aJouer = x.matchs.find((m) => m.aJouer);
  $('btn-tournoi-jouer').hidden = !(x.statut === 'en_cours' && aJouer);
  $('btn-tournoi-demarrer').hidden = !(x.statut === 'inscription' && x.createur);
  $('btn-tournoi-demarrer').disabled = x.joueurs.length !== x.taille;
  $('tournoi-info').textContent = x.statut === 'inscription' ? `${t('trAttente')} ${x.createur ? '' : t('trAttenteCreateur')}` : '';
  // Tableau : un bloc par tour
  const tours = [...new Set(x.matchs.map((m) => m.tour))];
  $('tournoi-tableau').replaceChildren(...tours.map((tour) => el('div', { class: 'carte' },
    el('h2', {}, nomTour(x.taille, tour)),
    ...x.matchs.filter((m) => m.tour === tour).map((m) => el('div', { class: `match-tournoi${m.moi ? ' moi' : ''}` },
      el('span', { class: m.gagnant && m.gagnant === m.j1 ? 'gagnant' : '' }, m.j1 || '?'),
      el('span', { class: 'attenue' }, ' – '),
      el('span', { class: m.gagnant && m.gagnant === m.j2 ? 'gagnant' : '' }, m.j2 || '?'),
      el('span', { class: 'attenue petit' }, m.gagnant ? ` · 🏆 ${m.gagnant}` : ` · ${t('trAJouer')}`))))));
}
async function creerTournoi(taille) {
  if (!pseudo()) return message('message-tournoi', t('trProfil'), true);
  try {
    const regles = avecReglesFixes(copieRegles());
    const code = await (await obtenirEnLigne()).tournoiCreer(pseudo(), taille, regles);
    await ouvrirTournoi(code);
  } catch (e) { message('message-tournoi', traduireErreur(e.message, t), true); }
}
$('btn-tournoi-4').addEventListener('click', () => creerTournoi(4));
$('btn-tournoi-8').addEventListener('click', () => creerTournoi(8));
$('btn-tournoi-rejoindre').addEventListener('click', async () => {
  const code = $('code-tournoi').value.trim().toUpperCase();
  if (!pseudo()) return message('message-tournoi', t('trProfil'), true);
  try {
    await (await obtenirEnLigne()).tournoiRejoindre(pseudo(), code);
    await ouvrirTournoi(code);
  } catch (e) { message('message-tournoi', traduireErreur(e.message, t), true); }
});
$('btn-tournoi-demarrer').addEventListener('click', async () => {
  try { await (await obtenirEnLigne()).tournoiDemarrer(tournoi.code); await rafraichirTournoi(); } catch (e) { message('message-tournoi-ecran', traduireErreur(e.message, t), true); }
});
$('btn-tournoi-actualiser').addEventListener('click', rafraichirTournoi);
$('btn-tournoi-jouer').addEventListener('click', async () => {
  try {
    const r = await (await obtenirEnLigne()).tournoiJouerMatch(tournoi, pseudo());
    clearInterval(minuteurTournoi);
    await ouvrirPartieEnLigne(r.code, r.place, r.jeton);
  } catch (e) { message('message-tournoi-ecran', traduireErreur(e.message, t), true); }
});
$('btn-tournoi-retour').addEventListener('click', () => { clearInterval(minuteurTournoi); aller('accueil'); afficherAccueil(); });

// ---------------------------------------------------------------- tutoriel (leçons pour débutants)
function lireTutoriel() {
  try { return normaliserTutoriel(JSON.parse(memoire.lire(CLE_TUTO) || 'null')); } catch { return normaliserTutoriel(null); }
}
function afficherTutorielAccueil() {
  const tu = lireTutoriel();
  const n = prochaineLecon(tu);
  $('tutoriel-total').textContent = t('tuFaites', { n: tu.faites.length, t: NB_LECONS });
  $('btn-tutoriel').textContent = n === null ? t('tuCommencer') : tu.faites.length ? t('tuContinuer', { n: n + 1 }) : t('tuCommencer');
  $('btn-tutoriel').classList.toggle('principal', n !== null);
}
function ouvrirLecon(n) {
  session = { mode: 'tuto', lecon: n, etat: departLecon(n, pseudo() || traduireNom('Rouge', t)), statut: 'en_cours' };
  aller('jeu');
  dessinerJeu();
  parler(`${t(`${LECONS[n].cle}Texte`)} ${t(`${LECONS[n].cle}But`)}`);
}
function dessinerTutoriel() {
  const actif = session && session.mode === 'tuto';
  $('tutoriel').hidden = !actif;
  if (!actif) return;
  const l = LECONS[session.lecon];
  $('tutoriel-titre').textContent = `${t('tuLecon', { n: session.lecon + 1, t: NB_LECONS })} · ${t(`${l.cle}Titre`)}`;
  $('tutoriel-texte').textContent = t(`${l.cle}Texte`);
  const fin = session.statut === 'reussi'
    ? `✅ ${t(`${l.cle}Fin`)}${session.lecon + 1 === NB_LECONS ? ` ${t('tuFini')}` : ''}`
    : session.statut === 'rate' ? `❌ ${t('tuRate')}` : `👉 ${t(`${l.cle}But`)}`;
  $('tutoriel-but').textContent = fin;
  $('tutoriel').className = `guide${session.statut === 'reussi' ? ' pb-bon' : session.statut === 'rate' ? ' pb-rate' : ''}`;
  $('btn-tu-suivante').hidden = session.statut !== 'reussi';
  $('btn-tu-suivante').textContent = session.lecon + 1 < NB_LECONS ? t('tuSuivante') : t('retour');
}
$('btn-tutoriel').addEventListener('click', () => ouvrirLecon(prochaineLecon(lireTutoriel()) ?? 0));
$('btn-tu-recommencer').addEventListener('click', () => { if (session && session.mode === 'tuto') ouvrirLecon(session.lecon); });
$('btn-tu-suivante').addEventListener('click', () => {
  if (!session || session.mode !== 'tuto') return;
  if (session.lecon + 1 < NB_LECONS) ouvrirLecon(session.lecon + 1);
  else { session = null; aller('accueil'); afficherAccueil(); }
});

// ---------------------------------------------------------------- mode histoire
function lireCampagne() {
  try { return JSON.parse(memoire.lire('thaayam:campagne') || 'null') || {}; } catch { return {}; }
}
function afficherCampagneAccueil() {
  const v = etatCampagne(lireCampagne());
  $('campagne-total').textContent = t('cpTotal', { n: v.total, max: v.max });
}
function jouerChapitre(cle) {
  session = { mode: 'local', etat: nouvellePartieCampagne(cle, pseudo() || traduireNom('Rouge', t)) };
  aller('jeu');
  dessinerJeu();
}
function afficherCampagne() {
  const v = etatCampagne(lireCampagne());
  $('campagne-total-ecran').textContent = t('cpTotal', { n: v.total, max: v.max });
  $('campagne-liste').replaceChildren(...v.liste.map((ch, i) => {
    const bouton = el('button', { class: ch.etoiles ? '' : 'principal', disabled: !ch.ouvert }, t('cpJouer'));
    bouton.addEventListener('click', () => jouerChapitre(ch.cle));
    return el('div', { class: `carte chapitre${ch.ouvert ? '' : ' verrou'}` },
      el('div', { class: 'chapitre-tete' },
        el('span', { class: 'chapitre-icone' }, ch.ouvert ? ch.icone : '🔒'),
        el('div', {},
          el('div', { class: 'attenue petit' }, t('cpChapitre', { n: i + 1 })),
          el('div', { class: 'chapitre-nom' }, t(`${ch.cle}Nom`))),
        el('span', { class: 'chapitre-etoiles' }, texteEtoiles(ch.etoiles))),
      el('p', { class: 'petit' }, ch.ouvert ? t(`${ch.cle}Intro`) : t('cpVerrou')),
      ch.ouvert ? bouton : '');
  }));
}
$('btn-campagne').addEventListener('click', () => { aller('campagne'); afficherCampagne(); });
$('btn-campagne-retour').addEventListener('click', () => { aller('accueil'); afficherAccueil(); });

// ---------------------------------------------------------------- saisons et classement mondial
const nomSaison = (cle) => t('saNom', partiesSaison(cle));
const texteBadge = (b) => { const x = badgeSaison(b.rang); return x ? `${x.emoji} ${t(x.cle)} · ${nomSaison(b.saison)}` : ''; };
/** creer : crée le profil en ligne s'il n'existe pas (pas sur l'accueil, où « Mes amis » le crée déjà). */
async function lireSaison(cle, creer = true) {
  const api = await obtenirEnLigne();
  const brut = await api.saison(cle, creer ? pseudo() : '');
  return brut ? normaliserSaison(brut, cle || saisonDe()) : null;
}
async function afficherSaisonAccueil() {
  const p = $('saison-resume');
  p.textContent = `${nomSaison(saisonDe())} · ${t('saJours', { n: joursRestants() })}`;
  if (!pseudo()) return;
  try {
    const s = await lireSaison('', false);
    if (!s) return;
    const badge = s.badges[0] ? ` · ${texteBadge(s.badges[0])}` : '';
    p.textContent = (s.moi ? t('saMoi', { r: s.moi.rang, t: s.total, p: s.moi.points }) : t('saPasEncore')) + badge;
  } catch { /* hors ligne : on garde le nom de la saison */ }
}
let saisonVue = '';
async function afficherSaison(cle) {
  saisonVue = cle || saisonDe();
  $('saison-nom').textContent = nomSaison(saisonVue);
  const actuelle = saisonVue === saisonDe();
  $('saison-jours').textContent = actuelle ? t('saJours', { n: joursRestants() }) : t('saTerminee');
  $('btn-saison-prec').disabled = saisonVue <= SAISON_DEBUT;
  $('btn-saison-suiv').disabled = actuelle;
  const ol = $('saison-liste');
  const moi = $('saison-moi');
  let s;
  try { s = await lireSaison(saisonVue); } catch {
    moi.textContent = t('saHorsLigne'); ol.replaceChildren(); $('saison-badges').hidden = true; return;
  }
  if (saisonVue !== (cle || saisonDe())) return; // l'utilisateur a changé de saison entre-temps
  if (!s) {
    moi.textContent = pseudo() ? t('saSupprime') : t('errPseudo');
    ol.replaceChildren(); $('saison-badges').hidden = true; return;
  }
  moi.textContent = s.moi ? t('saMoi', { r: s.moi.rang, t: s.total, p: s.moi.points }) : t('saPasEncore');
  $('saison-badges').hidden = !s.badges.length;
  $('saison-badges').replaceChildren(el('p', { class: 'attenue petit' }, t('saBadges')),
    ...s.badges.map((b) => el('div', { class: 'badge-saison' }, texteBadge(b))));
  const lignes = s.joueurs.map((x) => el('li', { class: x.moi ? 'moi' : '' },
    el('span', { class: 'rang' }, ['🥇', '🥈', '🥉'][x.rang - 1] || `${x.rang}.`),
    el('div', { class: 'qui' }, el('div', { class: 'nom' }, x.pseudo + (x.moi ? t('toi') : '')),
      el('div', { class: 'attenue petit' }, t('saPoints', { p: x.points, v: x.victoires })))));
  // Ma ligne, si je suis au-delà des 50 premiers
  if (s.moi && !s.joueurs.some((x) => x.moi)) {
    lignes.push(el('li', { class: 'moi' }, el('span', { class: 'rang' }, `${s.moi.rang}.`),
      el('div', { class: 'qui' }, el('div', { class: 'nom' }, pseudo() + t('toi')),
        el('div', { class: 'attenue petit' }, t('saPoints', { p: s.moi.points, v: s.moi.victoires })))));
  }
  ol.replaceChildren(...(lignes.length ? lignes : [el('li', { class: 'attenue petit' }, t('saVide'))]));
}
$('btn-saison').addEventListener('click', () => {
  if (!pseudo()) return message('message-accueil', t('errPseudo'), true);
  aller('saison'); afficherSaison('');
});
$('btn-saison-retour').addEventListener('click', () => { aller('accueil'); afficherAccueil(); });
$('btn-saison-prec').addEventListener('click', () => afficherSaison(saisonVoisine(saisonVue, -1)));
$('btn-saison-suiv').addEventListener('click', () => afficherSaison(saisonVoisine(saisonVue, 1)));

// ---------------------------------------------------------------- partie du jour
function lireJour() {
  try { return JSON.parse(memoire.lire('thaayam:jour') || 'null') || {}; } catch { return {}; }
}
const texteResultatJour = (r) => (r.gagne ? t('jrGagne', { n: r.lancers }) : t('jrPerdue', { n: r.lancers }));
/** Nouvelle partie du jour ; à partir du 2e essai de la journée, c'est de l'entraînement. */
function nouvellePartieJour() {
  const jour = jourDe();
  const s = lireJour();
  const e = nouvellePartieDuJour(pseudo(), jour);
  if (s.jour === jour && s.commence) e.entrainement = true;
  else memoire.ecrire('thaayam:jour', JSON.stringify({ jour, commence: true }));
  return e;
}
async function afficherJour() {
  const jour = jourDe();
  const s = lireJour();
  const etat = s.jour === jour && s.resultat ? texteResultatJour(s.resultat) : s.jour === jour && s.commence ? t('jrEnCours') : t('jrPasJouee');
  $('jour-etat').textContent = etat;
  $('btn-jour').textContent = s.jour === jour && s.commence ? t('jrRejouer') : t('jrJouer');
  const ol = $('jour-classement');
  try {
    const liste = trierJour(await (await obtenirEnLigne()).classementJour(jour));
    ol.hidden = !liste.length;
    ol.replaceChildren(el('li', { class: 'attenue petit' }, t('jrClassement')), ...liste.map((x) => el('li', { class: x.moi ? 'moi' : '' },
      el('span', { class: 'rang' }, ['🥇', '🥈', '🥉'][x.rang - 1] || `${x.rang}.`),
      el('div', { class: 'qui' }, el('div', { class: 'nom' }, x.pseudo + (x.moi ? t('toi') : '')),
        el('div', { class: 'attenue petit' }, texteResultatJour(x))))));
  } catch { ol.hidden = true; }
}
$('btn-jour').addEventListener('click', () => {
  if (!pseudo()) return message('message-accueil', t('errPseudo'), true);
  session = { mode: 'local', etat: nouvellePartieJour() };
  aller('jeu');
  dessinerJeu();
});

// ---------------------------------------------------------------- style des pions (à débloquer)
let stylePion = (() => { try { return localStorage.getItem('thaayam:stylePion') || 'spClassique'; } catch { return 'spClassique'; } })();
/** Places des joueurs de cet appareil (en ligne : ma place ; sinon les joueurs humains). */
function joueursDeCetAppareil(etat) {
  if (!session || !etat) return new Set();
  if (session.mode === 'ligne') return new Set(session.spectateur ? [] : [session.place]);
  return new Set(etat.joueurs.map((j, i) => (j.ordi ? -1 : i)).filter((i) => i >= 0));
}
function decorer(grp, cx, cy, r, style) {
  decorPion(style, cx, cy, r).forEach((f) => {
    if (f.type === 'circle') svg('circle', { cx: f.cx, cy: f.cy, r: f.r, fill: f.fill, stroke: f.stroke, 'stroke-width': f.largeur }, grp);
    else svg('polygon', { points: f.points, fill: f.fill, stroke: f.stroke, 'stroke-width': f.largeur, 'stroke-linejoin': 'round' }, grp);
  });
}
function dessinerStyles() {
  const p = lireProgression();
  const choisi = styleValide(stylePion, p);
  $('prog-styles').replaceChildren(...stylesPions(p).map((x) => {
    const b = el('button', { type: 'button', class: `style-pion${x.cle === choisi ? ' choisi' : ''}${x.debloque ? '' : ' verrouille'}` },
      el('span', { class: 'icone' }, x.debloque ? x.icone : '🔒'), el('span', { class: 'petit' }, t(x.cle)),
      el('span', { class: 'attenue petit' }, x.debloque ? (x.cle === choisi ? t('spChoisi') : t('spChoisir'))
        : x.trophees ? t('spTrophees', { n: x.trophees }) : t('spNiveau', { n: x.niveau })));
    b.disabled = !x.debloque;
    b.addEventListener('click', () => {
      stylePion = x.cle;
      try { localStorage.setItem('thaayam:stylePion', x.cle); } catch { /* navigation privée */ }
      dessinerStyles();
    });
    return b;
  }));
}

// ---------------------------------------------------------------- progression (XP, niveaux, cote, trophées, défis)
function lireProgression() {
  try { return normaliserProgression(JSON.parse(memoire.lire('thaayam:progression') || 'null')); } catch { return normaliserProgression(null); }
}

/** Bandeau de fin de partie : XP gagnés, nouvelle cote, niveau, trophées et défis. */
function montrerGain(gain) {
  const zone = $('gain-partie');
  if (!gain) { zone.hidden = true; return; }
  const d = gain.variation > 0 ? `+${gain.variation}` : String(gain.variation);
  const lignes = [t('gainPartie', { xp: gain.xp, c: gain.cote, d })];
  if (gain.niveauApres > gain.niveauAvant) lignes.push(t('gainNiveau', { n: gain.niveauApres }));
  gain.defis.forEach((x) => lignes.push(t('gainDefi', { nom: t(x) })));
  gain.trophees.forEach((x) => lignes.push(t('gainTrophee', { nom: t(x) })));
  zone.replaceChildren(...lignes.map((l, i) => el('div', { class: i ? 'gain-plus' : 'gain-xp' }, l)));
  zone.hidden = false;
}

/** Niveau, barre d'XP, rang et cote (accueil et écran « Ma progression »). */
function enteteProgression(p) {
  const nv = niveauDe(p.xp);
  const rg = rangDe(p.cote);
  const barre = el('div', { class: 'barre-xp' }, el('span', { style: `width:${Math.round((100 * nv.xpDansNiveau) / nv.xpPourSuivant)}%` }));
  return [
    el('div', { class: 'prog-ligne' },
      el('span', { class: 'prog-niveau' }, t('progNiveau', { n: nv.niveau })),
      el('span', { class: 'prog-rang' }, `${rg.icone} ${t(rg.cle)} · ${t('progCote', { c: p.cote })}`)),
    barre,
    el('div', { class: 'attenue petit prog-ligne' },
      el('span', {}, t('progXp', { x: nv.xpDansNiveau, y: nv.xpPourSuivant })),
      rg.suivant ? el('span', {}, t('progRangSuivant', { n: rg.manque, rang: t(rg.suivant.cle) })) : ''),
  ];
}

function afficherProgressionAccueil() {
  const p = lireProgression();
  const zone = $('resume-progression');
  if (!p.parties) zone.replaceChildren(el('p', { class: 'attenue petit' }, t('progAucune')));
  else zone.replaceChildren(...enteteProgression(p));
}

/** Courbe de la cote (SVG), partie après partie. */
function courbeCote(historique) {
  const pts = [{ c: 1000 }, ...historique].map((h) => h.c);
  const L = 320; const H = 140; const m = 28;
  const min = Math.min(...pts) - 20; const max = Math.max(...pts) + 20;
  const x = (i) => m + ((L - m - 6) * i) / Math.max(1, pts.length - 1);
  const y = (c) => 8 + ((H - 24) * (max - c)) / (max - min);
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', `0 0 ${L} ${H}`);
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', t('progCourbe'));
  const ajouter = (tag, attrs, texte) => { const e = svg(tag, attrs, s); if (texte != null) e.textContent = texte; return e; };
  [max - 20, Math.round((max + min) / 2), min + 20].forEach((c) => {
    ajouter('line', { x1: m, x2: L - 4, y1: y(c), y2: y(c), class: 'grille' });
    ajouter('text', { x: 2, y: y(c) + 4, class: 'etiquette' }, String(Math.round(c)));
  });
  ajouter('polyline', { points: pts.map((c, i) => `${x(i)},${y(c)}`).join(' '), class: 'trace' });
  pts.forEach((c, i) => { if (i === pts.length - 1) ajouter('circle', { cx: x(i), cy: y(c), r: 4, class: 'point' }); });
  return s;
}

function dessinerProgression() {
  const p = lireProgression();
  $('prog-entete').replaceChildren(...(p.parties ? enteteProgression(p) : [el('p', { class: 'attenue' }, t('progAucune'))]));
  $('prog-bilan').textContent = [p.parties ? t('progBilan', { p: p.parties, v: p.victoires, s: p.meilleureSerie }) : '',
    p.problemes.resolus ? t('pbBilan', { n: p.problemes.resolus, s: p.problemes.serie }) : ''].filter(Boolean).join(' · ');
  $('prog-courbe').replaceChildren(p.historique.length ? courbeCote(p.historique) : el('p', { class: 'attenue petit' }, t('progAucune')));
  $('prog-defis').replaceChildren(...etatDefis(p).map((d) => el('div', { class: `defi${d.fait ? ' fait' : ''}` },
    el('div', { class: 'prog-ligne' }, el('span', {}, t(d.cle)), el('span', { class: 'attenue petit' }, d.fait ? t('progDefiFini') : `${d.valeur} / ${d.but}`)),
    el('div', { class: 'barre-xp' }, el('span', { style: `width:${Math.round((100 * d.valeur) / d.but)}%` })))));
  const obtenus = TROPHEES.filter((x) => p.trophees[x.cle]).length;
  $('prog-trophees-titre').textContent = t('progTrophees', { n: obtenus, t: TROPHEES.length });
  $('prog-trophees').replaceChildren(...TROPHEES.map((x) => el('div', { class: `trophee${p.trophees[x.cle] ? '' : ' verrouille'}`, title: t(x.cle) },
    el('span', { class: 'icone' }, p.trophees[x.cle] ? x.icone : '🔒'), el('span', { class: 'petit' }, t(x.cle)))));
}
$('btn-progression').addEventListener('click', () => { aller('progression'); dessinerProgression(); dessinerStyles(); });
$('btn-progression-retour').addEventListener('click', () => { aller('accueil'); afficherAccueil(); });

/** Parties en ligne de cet appareil, pour les reprendre en un clic. */
async function afficherMesParties() {
  const carte = $('mes-parties');
  let liste = [];
  try { liste = JSON.parse(memoire.lire('thaayam:mes-parties') || '[]'); } catch { /* rien */ }
  if (!liste.length) { carte.hidden = true; return; }
  try {
    const parties = await (await obtenirEnLigne()).mesParties();
    const zone = $('liste-mes-parties');
    zone.innerHTML = '';
    parties.forEach((p) => {
      const noms = p.joueurs.map((j) => nomAffiche(j.nom)).join(', ');
      const etat = p.statut === 'attente' ? t('partieAttente') : p.aMoi ? t('partieAMoi') : t('partieEnCours');
      const b = el('button', { class: p.aMoi ? 'principal' : '' },
        el('span', { class: 'code-partie' }, p.code), ' ', el('span', { class: 'petit' }, `${etat} · ${noms}`));
      b.addEventListener('click', async () => {
        try { await ouvrirPartieEnLigne(p.code, p.place, p.jeton); } catch (e) { message('message-accueil', traduireErreur(e.message, t), true); }
      });
      zone.append(b);
    });
    carte.hidden = parties.length === 0;
  } catch {
    carte.hidden = true; // hors ligne : on n'affiche rien
  }
}

$('pseudo').value = memoire.lire('thaayam:pseudo') || '';
// Pseudo changé : on met à jour le profil (amis, classement) s'il existe
$('pseudo').addEventListener('change', async () => {
  const p = pseudo();
  if (!p) return afficherSocial();
  try {
    const api = await obtenirEnLigne();
    if (await api.profilLocal()) await api.profil(p);
  } catch { /* hors ligne */ }
  afficherSocial();
});

// ---------------------------------------------------------------- amis, invitations, classement
let social = null; // { profil, amis, invitations, classement }
let minuteurSocial = null;
function cacherSocial(texte) {
  $('zone-amis').innerHTML = '';
  $('zone-amis').append(el('p', { class: 'attenue petit' }, texte));
  $('carte-invitations').hidden = true;
  $('carte-classement').hidden = true;
}
async function afficherSocial() {
  clearTimeout(minuteurSocial);
  const p = $('pseudo').value.trim();
  if (!p) return cacherSocial(t('amisPseudo'));
  try {
    social = await (await obtenirEnLigne()).social(p);
  } catch (e) {
    social = null;
    cacherSocial(navigator.onLine === false ? t('amisHorsLigne') : traduireErreur(e.message, t));
    if (/Données en ligne supprimées/.test(e.message)) {
      $('zone-amis').append(el('button', { type: 'button', onclick: async () => {
        try { await (await obtenirEnLigne()).profil(p); afficherSocial(); } catch (x) { cacherSocial(traduireErreur(x.message, t)); }
      } }, t('supprRecreer')));
    }
    return;
  }
  dessinerSocial();
  // Les invitations arrivent sans recharger la page
  minuteurSocial = setTimeout(() => { if (!$('ecran-accueil').hidden) afficherSocial(); }, 20000);
}

function dessinerSocial() {
  const s = social;
  const zone = $('zone-amis');
  zone.innerHTML = '';
  zone.append(el('div', { class: 'mon-code-ami' }, el('span', { class: 'attenue petit' }, t('monCodeAmi')),
    el('strong', { class: 'code-ami' }, s.profil.code_ami)));
  zone.append(el('button', { type: 'button', onclick: async () => {
    const texte = t('messageCodeAmi', { code: s.profil.code_ami });
    if (navigator.share) {
      try { await navigator.share({ title: 'Thaayam', text: texte, url: `${location.origin}${location.pathname}` }); } catch { /* annulé */ }
    } else {
      try { await navigator.clipboard.writeText(texte); message('message-amis', t('codeAmiCopie')); } catch { message('message-amis', texte); }
    }
  } }, t('partagerCodeAmi')));
  const champ = el('input', { maxlength: 6, placeholder: t('codeAmiPlaceholder'), autocapitalize: 'characters', class: 'champ-code' });
  const ajouter = el('button', { type: 'button', class: 'principal' }, t('ajouterAmi'));
  ajouter.addEventListener('click', async () => {
    const code = champ.value.trim().toUpperCase();
    if (code.length !== 6) return message('message-amis', t('errCodeAmi'), true);
    ajouter.disabled = true;
    try {
      const a = await (await obtenirEnLigne()).ajouterAmi(code);
      await afficherSocial();
      message('message-amis', t('amiAjoute', { nom: a.pseudo }));
    } catch (e) {
      message('message-amis', traduireErreur(e.message, t), true);
      ajouter.disabled = false;
    }
  });
  zone.append(el('div', { class: 'ligne' }, champ, ajouter), el('p', { id: 'message-amis', class: 'message petit' }));
  if (!s.amis.length) zone.append(el('p', { class: 'attenue petit' }, t('aucunAmi')));
  const liste = el('ul', { class: 'liste-amis' });
  s.amis.forEach((a) => {
    liste.append(el('li', {}, el('span', { class: 'nom-ami' }, a.pseudo),
      el('button', { type: 'button', class: 'discret petit', onclick: async () => {
        if (!window.confirm(t('retirerAmiConfirmer', { nom: a.pseudo }))) return;
        try { await (await obtenirEnLigne()).retirerAmi(a.id); afficherSocial(); } catch (e) { message('message-amis', traduireErreur(e.message, t), true); }
      } }, t('retirerAmi'))));
  });
  zone.append(liste);
  // Google Play : chacun peut supprimer ses données en ligne depuis l'appli
  zone.append(el('p', { class: 'petit' },
    el('button', { type: 'button', class: 'discret petit', id: 'btn-supprimer-donnees', onclick: async () => {
      if (!window.confirm(t('supprConfirmer'))) return;
      try { await (await obtenirEnLigne()).supprimerMesDonnees(); social = null; afficherSocial(); }
      catch (e) { message('message-amis', traduireErreur(e.message, t), true); }
    } }, t('supprDonnees')),
    ' · ', el('a', { href: 'confidentialite.html', target: '_blank', rel: 'noopener' }, t('confidentialite'))));

  // Parties de mes amis en ce moment : on peut les regarder
  if (s.en_direct && s.en_direct.length) {
    zone.append(el('p', { class: 'attenue petit' }, t('spEnDirect')));
    s.en_direct.forEach((x) => {
      const b = el('button', { type: 'button' }, `${t('spRegarder')} · ${t('spPartie', { amis: x.amis.join(', '), n: x.joueurs })}`);
      b.addEventListener('click', () => ouvrirSpectateur(x.code).catch((e) => message('message-amis', traduireErreur(e.message, t), true)));
      zone.append(b);
    });
  }

  // Invitations reçues
  $('carte-invitations').hidden = !s.invitations.length;
  $('liste-invitations').innerHTML = '';
  s.invitations.forEach((inv) => {
    $('liste-invitations').append(el('button', { class: 'principal', onclick: () => rejoindrePartie(inv.code) },
      t('invitePar', { nom: inv.de, code: inv.code })));
  });

  // Classement : moi et mes amis
  const lignes = trierClassement(s.classement);
  $('carte-classement').hidden = !s.amis.length && !lignes.some((x) => x.parties);
  const ol = $('liste-classement');
  ol.innerHTML = '';
  if (!lignes.some((x) => x.parties)) ol.append(el('li', { class: 'attenue petit' }, t('classementVide')));
  lignes.forEach((x) => {
    const nv = niveauJoueur(x.victoires);
    // Avec la cote en ligne (serveur) : rang et cote ; sinon l'ancien niveau selon les victoires
    const rg = x.cote != null ? rangDe(x.cote) : null;
    const titre = rg ? `${rg.icone} ${t(rg.cle)} · ${t('coteEnLigne', { c: x.cote })}` : `${nv.icone} ${t(nv.cle)}`;
    ol.append(el('li', { class: x.moi ? 'moi' : '' },
      el('span', { class: 'rang' }, ['🥇', '🥈', '🥉'][x.rang - 1] || `${x.rang}.`),
      el('div', { class: 'qui' },
        el('div', { class: 'nom' }, x.pseudo + (x.moi ? t('toi') : '')),
        el('div', { class: 'attenue petit' }, `${titre} · ${t('classementLigne', { v: x.victoires, p: x.parties })}`),
        x.moi && !rg && nv.prochain ? el('div', { class: 'attenue petit' }, t('prochainNiveau', { n: nv.prochain })) : '')));
  });
}

async function rejoindrePartie(code) {
  if (!pseudo()) return message('message-accueil', t('errPseudo'), true);
  message('message-accueil', t('connexion'));
  try {
    const api = await obtenirEnLigne();
    const r = await api.rejoindre(code, pseudo());
    await ouvrirPartieEnLigne(r.code, r.place, r.jeton);
    message('message-accueil', '');
  } catch (e) {
    message('message-accueil', traduireErreur(e.message, t), true);
  }
}

/** Dans le salon : inviter mes amis dans la partie. */
async function afficherAmisSalon() {
  const carte = $('salon-amis');
  if (!session || session.mode !== 'ligne' || session.partie.statut !== 'attente') { carte.hidden = true; return; }
  if (!social) {
    try { social = await (await obtenirEnLigne()).social(pseudo() || session.partie.joueurs[session.place].nom); } catch { carte.hidden = true; return; }
  }
  const presents = new Set(session.partie.joueurs.map((j) => j.nom));
  const amis = social.amis.filter((a) => !presents.has(a.pseudo));
  carte.hidden = !amis.length;
  const zone = $('salon-liste-amis');
  zone.innerHTML = '';
  session.invites = session.invites || new Set();
  amis.forEach((a) => {
    const deja = session.invites.has(a.id);
    const b = el('button', { type: 'button', class: deja ? '' : 'principal', disabled: deja }, deja ? t('invite') : t('inviter'));
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await (await obtenirEnLigne()).inviter(a.id, session.partie.code);
        session.invites.add(a.id);
        b.textContent = t('invite');
        b.className = '';
      } catch (e) {
        message('salon-message', traduireErreur(e.message, t), true);
        b.disabled = false;
      }
    });
    zone.append(el('div', { class: 'ligne-ami' }, el('span', { class: 'nom-ami' }, a.pseudo), b));
  });
}

// ---------------------------------------------------------------- dernières parties (à revoir)
const CLE_REPLAYS = 'thaayam:replays';
function lireReplays() {
  try { const l = JSON.parse(memoire.lire(CLE_REPLAYS) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
function garderReplay(etat) {
  if (!Array.isArray(etat.histo) || !etat.histo.length) return;
  const empreinte = JSON.stringify(etat.histo);
  const liste = lireReplays().filter((r) => r && r.etat && JSON.stringify(r.etat.histo) !== empreinte);
  memoire.ecrire(CLE_REPLAYS, JSON.stringify([{ quand: Date.now(), etat }, ...liste].slice(0, 5)));
}
function afficherReplays() {
  const liste = lireReplays();
  $('carte-replays').hidden = !liste.length;
  $('liste-replays').innerHTML = '';
  liste.forEach((r) => {
    const e = r.etat;
    const date = new Date(r.quand).toLocaleString(t.langue, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    $('liste-replays').append(el('button', { type: 'button', onclick: () => ouvrirRevoir(e, 'accueil') },
      el('span', { class: 'petit' }, `${date} · ${e.joueurs.map((j) => nomAffiche(j.nom)).join(', ')}`),
      el('span', { class: 'petit attenue' }, t('replayGagnant', { nom: nomAffiche(e.joueurs[e.gagnant].nom) }))));
  });
}

// ---------------------------------------------------------------- notifications et mode hors ligne
const swPret = 'serviceWorker' in navigator
  ? navigator.serviceWorker.register('sw.js').catch(() => null)
  : Promise.resolve(null);
function appareilId() {
  let id = memoire.lire('thaayam:appareil');
  if (!id) {
    id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    memoire.ecrire('thaayam:appareil', id);
  }
  return id.slice(0, 64);
}
const notifsPossibles = () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
const notifsActives = () => notifsPossibles() && memoire.lire('thaayam:notifs') === 'oui' && Notification.permission === 'granted';
function majNotifs() {
  const actif = notifsActives();
  $('btn-notifs').textContent = actif ? t('notifsActives') : t('notifsActiver');
  $('btn-notifs').disabled = actif;
  $('btn-notifs').classList.toggle('principal', !actif);
  $('btn-notifs-couper').hidden = !actif;
}
function octetsCle(base64) {
  const b = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}
/** Abonne cet appareil (notifications même quand le jeu est fermé). Renvoie false si le serveur n'est pas prêt. */
async function abonnerAppareil() {
  const api = await obtenirEnLigne();
  if (!(await api.profilLocal())) await api.profil(pseudo());
  const cle = await api.cleNotifs();
  if (!cle) return false;
  const reg = await swPret;
  if (!reg) return false;
  await navigator.serviceWorker.ready;
  let abo = await reg.pushManager.getSubscription();
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octetsCle(cle) });
  await api.abonner(appareilId(), 'web', abo.toJSON(), t.langue);
  return true;
}
$('btn-notifs').addEventListener('click', async () => {
  if (!notifsPossibles()) return message('message-notifs', t('notifsIndispo'), true);
  if (!pseudo()) return message('message-notifs', t('errPseudo'), true);
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return message('message-notifs', t('notifsRefusees'), true);
  memoire.ecrire('thaayam:notifs', 'oui');
  majNotifs();
  try {
    message('message-notifs', (await abonnerAppareil()) ? '' : t('notifsPasPretes'));
  } catch (e) {
    message('message-notifs', traduireErreur(e.message, t), true);
  }
});
$('btn-notifs-couper').addEventListener('click', async () => {
  memoire.ecrire('thaayam:notifs', 'non');
  majNotifs();
  message('message-notifs', '');
  try {
    await (await obtenirEnLigne()).abonner(appareilId(), 'web', null, t.langue);
    const reg = await swPret;
    const abo = reg && (await reg.pushManager.getSubscription());
    if (abo) await abo.unsubscribe();
  } catch { /* hors ligne */ }
});
/** La langue des notifications suit celle du jeu. */
function reabonnerLangue() {
  if (typeof notifsActives === 'function' && notifsActives()) abonnerAppareil().catch(() => {});
}

/** C'est à moi de jouer : son, vibration, et notification si le jeu est en arrière-plan. */
const titreNormal = document.title;
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = titreNormal; });
async function signalerMonTour(code) {
  sons.tour();
  if (!document.hidden) return;
  document.title = t('titreTonTour');
  if (!notifsPossibles() || Notification.permission !== 'granted') return;
  try {
    const reg = await swPret;
    if (reg) reg.showNotification('Thaayam', { body: t('notifTour', { code }), tag: `thaayam-${code}`, icon: 'icone-192.png',
      badge: 'icone-192.png', data: { url: `${location.origin}${location.pathname}?code=${code}` } });
  } catch { /* ignoré */ }
}

$('btn-creer').addEventListener('click', () => {
  if (!pseudo()) return message('message-accueil', t('errPseudo'), true);
  ouvrirReglages('ligne');
});
$('btn-local').addEventListener('click', () => { ordiLocal = [false, false, false, false]; ouvrirReglages('local'); });
$('btn-ordi').addEventListener('click', () => { nbLocal = 2; ordiLocal = [false, true, true, true]; ouvrirReglages('local'); });
$('btn-rejoindre').addEventListener('click', () => {
  const code = $('code-rejoindre').value.trim().toUpperCase();
  if (!pseudo()) return message('message-accueil', t('errPseudo'), true);
  if (code.length !== 5) return message('message-accueil', t('errCode'), true);
  rejoindrePartie(code);
});
// Partie sur cet appareil gardée en mémoire : on peut la reprendre après être allé voir les règles (ou après avoir fermé la page)
function partieLocaleGardee() {
  try {
    const g = JSON.parse(memoire.lire('thaayam:partieLocale') || 'null');
    return g && g.etat && g.etat.phase !== 'fini' && Array.isArray(g.etat.joueurs) ? g : null;
  } catch { return null; }
}
function garderPartieLocale() {
  if (!session || session.mode !== 'local' || !session.etat) return;
  const e = session.etat;
  memoire.ecrire('thaayam:partieLocale', e.phase === 'fini' ? '' : JSON.stringify({ guide: !!session.guide, etat: e }));
}
$('btn-reprendre').addEventListener('click', () => {
  const g = partieLocaleGardee();
  if (!g) { $('btn-reprendre').hidden = true; return; }
  session = { mode: 'local', guide: g.guide, etat: g.etat };
  aller('jeu');
  dessinerJeu();
});
$('btn-guide').addEventListener('click', () => {
  session = { mode: 'local', guide: true, etat: nouvellePartieGuidee(pseudo()) };
  aller('jeu');
  dessinerJeu();
});

// ---------------------------------------------------------------- réglages
let modeReglages = 'ligne';
let edition = null;
let nbLocal = 2;
let ordiLocal = [false, true, true, true]; // joueurs joués par l'ordinateur
let niveauOrdi = (() => { try { return localStorage.getItem('thaayam:niveau') || 'normal'; } catch { return 'normal'; } })();
let styleOrdi = (() => { try { return localStorage.getItem('thaayam:styleOrdi') || 'equilibre'; } catch { return 'equilibre'; } })();

function ouvrirReglages(mode) {
  modeReglages = mode;
  try {
    edition = avecReglesFixes(normaliserRegles(JSON.parse(memoire.lire('thaayam:regles:v5')) || REGLES_PAR_DEFAUT).regles);
  } catch {
    edition = avecReglesFixes(copieRegles());
  }
  $('titre-reglages').textContent = mode === 'local' ? t('titreLocal') : t('titreLigne');
  $('btn-valider-regles').textContent = mode === 'local' ? t('commencer') : t('creerLaPartie');
  construireFormulaire();
  aller('reglages');
}

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  enfants.flat().forEach((c) => e.append(c));
  return e;
}

function choix(options, actuel, surChoix) {
  const boite = el('div', { class: 'choix' });
  options.forEach(([valeur, texte]) => {
    const b = el('button', { type: 'button', class: valeur === actuel ? 'actif' : '' }, texte);
    b.addEventListener('click', () => {
      boite.querySelectorAll('button').forEach((x) => x.classList.remove('actif'));
      b.classList.add('actif');
      surChoix(valeur);
    });
    boite.append(b);
  });
  return boite;
}

function caseACocher(texte, coche, surChange, aide) {
  return el('label', { class: 'case' },
    el('input', { type: 'checkbox', checked: coche, onchange: (e) => { surChange(e.target.checked); verifierReglages(); } }),
    el('span', {}, texte, aide ? el('div', { class: 'aide' }, aide) : ''));
}

function construireFormulaire() {
  const f = $('form-regles');
  f.innerHTML = '';
  const r = edition;

  if (modeReglages === 'local') {
    const noms = el('div', { class: 'formulaire' });
    const dessinerNoms = () => {
      noms.innerHTML = '';
      for (let i = 0; i < nbLocal; i++) {
        const nomParDefaut = ordiLocal[i] ? t('ordiCouleur', { couleur: nomAffiche(COULEURS[i].nom).toLowerCase() }) : i === 0 ? ($('pseudo').value.trim() || nomAffiche(COULEURS[i].nom)) : nomAffiche(COULEURS[i].nom);
        noms.append(el('div', { class: 'ligne-joueur' },
          el('label', {},
            el('span', {}, el('span', { class: 'pastille', style: `display:inline-block;background:${COULEURS[i].code};vertical-align:middle;margin-right:6px` }), t('joueurN', { n: i + 1 })),
            el('input', { id: `nom-${i}`, maxlength: 20, value: nomParDefaut })),
          el('label', { class: 'case' },
            el('input', { type: 'checkbox', id: `ordi-${i}`, checked: ordiLocal[i],
              onchange: (e) => { ordiLocal[i] = e.target.checked; dessinerNoms(); } }),
            el('span', {}, t('ordinateur')))));
      }
    };
    dessinerNoms();
    f.append(el('fieldset', {}, el('legend', {}, t('joueurs')),
      choix([2, 3, 4].map((n) => [n, t('nJoueurs', { n })]), nbLocal, (v) => { nbLocal = v; dessinerNoms(); }),
      noms,
      el('label', {}, t('niveauOrdi'),
        choix(['facile', 'normal', 'fort', 'expert'].map((n) => [n, t(n)]), niveauOrdi, (v) => {
          niveauOrdi = v;
          try { localStorage.setItem('thaayam:niveau', v); } catch { /* ignoré */ }
        })),
      el('label', {}, t('styleOrdi'),
        choix(['equilibre', 'prudent', 'agressif'].map((n) => [n, t(n)]), styleOrdi, (v) => {
          styleOrdi = v;
          try { localStorage.setItem('thaayam:styleOrdi', v); } catch { /* ignoré */ }
        })),
      el('span', { class: 'aide' }, t('styleOrdiAide'))));
  }

  // Plateau toujours en croix (REGLES_FIXES) : seul le nombre de pions se choisit
  f.append(el('fieldset', {}, el('legend', {}, t('plateau')),
    el('label', {}, t('pionsParJoueur'),
      (() => {
        const s = el('select', { onchange: (e) => { r.nbPions = Number(e.target.value); verifierReglages(); } });
        for (let i = 1; i <= 12; i++) s.append(el('option', { value: i, selected: i === r.nbPions }, String(i)));
        return s;
      })()),
    // Jeu par équipes : seulement à 4 joueurs (ignoré sinon)
    el('label', { class: 'case' },
      el('input', { type: 'checkbox', id: 'case-equipes', checked: !!r.equipes, onchange: (e) => { r.equipes = e.target.checked; } }),
      el('span', {}, t('equipes'))),
    el('span', { class: 'aide' }, t('equipesAide'))));

  const blocCauris = el('div', { class: 'formulaire' },
    el('label', {}, t('nbCauris'),
      (() => {
        const s = el('select', { onchange: (e) => { r.des.nbCauris = Number(e.target.value); verifierReglages(); } });
        for (let i = 2; i <= 7; i++) s.append(el('option', { value: i, selected: i === r.des.nbCauris }, String(i)));
        return s;
      })()),
    el('label', {}, t('valeurZeroCauri'),
      el('input', { type: 'number', min: 1, max: 24, value: r.des.valeurZero, inputmode: 'numeric',
        oninput: (e) => { r.des.valeurZero = Number(e.target.value); verifierReglages(); } }),
      el('span', { class: 'aide' }, 'Souvent 8 avec 4 cauris, 12 avec 6 cauris.')));
  const blocDes = el('div', { class: 'formulaire' },
    el('label', {}, t('nbDes'),
      (() => {
        const s = el('select', { onchange: (e) => { r.des.nbDes = Number(e.target.value); verifierReglages(); } });
        for (let i = 1; i <= 3; i++) s.append(el('option', { value: i, selected: i === r.des.nbDes }, String(i)));
        return s;
      })()),
    el('label', {}, t('faces'),
      el('input', { value: r.des.faces.join(', '), oninput: (e) => { r.des.faces = lireListe(e.target.value); verifierReglages(); } }),
      el('span', { class: 'aide' }, t('aideFaces'))),
    el('label', {}, t('toutZero'),
      el('input', { type: 'number', min: 0, max: 24, value: r.des.valeurToutZero, inputmode: 'numeric',
        oninput: (e) => { r.des.valeurToutZero = Number(e.target.value); verifierReglages(); } }),
      el('span', { class: 'aide' }, t('aideToutZero'))),
    el('label', {}, t('doubles'),
      el('input', { id: 'champ-doubles', value: r.doublesRejouer.join(', '),
        oninput: (e) => { r.doublesRejouer = lireListe(e.target.value); verifierReglages(); } }),
      el('span', { class: 'aide' }, t('aideDoubles'))));
  const entree = el('input', { id: 'champ-entree', value: r.valeursEntree.join(', '),
    oninput: (e) => { r.valeursEntree = lireListe(e.target.value); verifierReglages(); } });
  const rejouer = el('input', { id: 'champ-rejouer', value: r.valeursRejouer.join(', '),
    oninput: (e) => { r.valeursRejouer = lireListe(e.target.value); verifierReglages(); } });
  // Cauris : plus proposés (remplacés par le dé classique) ; le dé classique n'a rien à régler
  const montrerDes = () => { blocCauris.hidden = r.des.type !== 'cauris'; blocDes.hidden = r.des.type !== 'desLongs'; };
  montrerDes();

  f.append(el('fieldset', {}, el('legend', {}, t('lancerLegende')),
    choix([['desLongs', t('desLongs')], ['de6', t('de6')]], r.des.type, (v) => {
      r.des.type = v;
      // Dé classique : 1 dé, faces 1 à 6 ; retour aux dés longs : 2 dés, faces 0 à 3
      r.des.nbDes = v === 'de6' ? 1 : 2;
      r.des.faces = v === 'de6' ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3];
      blocDes.querySelector('select').value = String(r.des.nbDes);
      blocDes.querySelectorAll('input')[0].value = r.des.faces.join(', ');
      r.valeursEntree = [...PRESETS_DES[v].valeursEntree];
      r.valeursRejouer = [...PRESETS_DES[v].valeursRejouer];
      r.doublesRejouer = [...PRESETS_DES[v].doublesRejouer];
      blocDes.querySelector('#champ-doubles').value = r.doublesRejouer.join(', ');
      entree.value = r.valeursEntree.join(', ');
      rejouer.value = r.valeursRejouer.join(', ');
      montrerDes();
      verifierReglages();
    }),
    blocCauris, blocDes,
    el('div', { id: 'valeurs-possibles', class: 'aide' }),
    el('label', {}, t('valeursEntree'), entree),
    el('label', {}, t('valeursRejouer'), rejouer)));

  // Déplacements : règles fixes (REGLES_FIXES), plus de choix à faire


  verifierReglages();
}

function verifierReglages() {
  const { erreurs } = normaliserRegles(edition);
  const vp = $('valeurs-possibles');
  if (vp) vp.textContent = t('valeursPossibles', { v: valeursPossibles(edition).join(', ') });
  message('erreurs-regles', erreurs.map((e) => traduireErreur(e, t)).join(' '), true);
  $('btn-valider-regles').disabled = erreurs.length > 0;
  return erreurs.length === 0;
}

$('form-regles').addEventListener('submit', (e) => e.preventDefault());
$('btn-valider-regles').addEventListener('click', async () => {
  if (!verifierReglages()) return;
  const regles = avecReglesFixes(normaliserRegles(edition).regles);
  memoire.ecrire('thaayam:regles:v5', JSON.stringify(regles));
  if (modeReglages === 'local') {
    // Les noms par défaut sont gardés en français (« Rouge », « Ordi vert ») pour être traduits à l'affichage
    const nomCanonique = (i) => {
      const brut = $(`nom-${i}`).value.trim();
      const defauts = [COULEURS[i].nom, `Ordi ${COULEURS[i].nom.toLowerCase()}`];
      return defauts.find((d) => nomAffiche(d) === brut) || brut || COULEURS[i].nom;
    };
    const joueurs = Array.from({ length: nbLocal }, (_, i) => ({ nom: nomCanonique(i), ordi: ordiLocal[i] ? niveauOrdi : false, style: styleOrdi }));
    session = { mode: 'local', etat: nouvellePartie(regles, joueurs) };
    aller('jeu');
    dessinerJeu();
    return;
  }
  const b = $('btn-valider-regles');
  b.disabled = true;
  message('erreurs-regles', t('creation'));
  try {
    const api = await obtenirEnLigne();
    const r = await api.creer(regles, pseudo());
    message('erreurs-regles', '');
    await ouvrirPartieEnLigne(r.code, r.place, r.jeton);
  } catch (e) {
    message('erreurs-regles', traduireErreur(e.message, t), true);
  } finally {
    b.disabled = false;
  }
});

// ---------------------------------------------------------------- en ligne
let session = null; // { mode, etat, partie?, place?, jeton?, arret? }

function arreterSuivi() {
  if (session && session.arret) session.arret();
  if (session) session.arret = null;
  arreterPartieSociale();
}

async function ouvrirPartieEnLigne(code, place, jeton) {
  arreterSuivi();
  const api = await obtenirEnLigne();
  const partie = await api.lire(code);
  session = { mode: 'ligne', partie, etat: partie.etat, place, jeton, reactionVue: partie.reaction ? partie.reaction.n : 0 };
  session.arret = api.suivre(code, (nouvelle) => traiterMiseAJour(nouvelle));
  history.replaceState(null, '', `?code=${code}`);
  demarrerPartieSociale(code);
  afficherPartieEnLigne();
}

/** Regarder la partie en ligne d'un ami, sans jouer (pas de place, pas de discussion ni d'appel). */
async function ouvrirSpectateur(code) {
  arreterSuivi();
  const api = await obtenirEnLigne();
  const partie = await api.lire(code);
  session = { mode: 'ligne', spectateur: true, partie, etat: partie.etat, place: -1, jeton: null, reactionVue: partie.reaction ? partie.reaction.n : 0 };
  session.arret = api.suivre(code, (nouvelle) => traiterMiseAJour(nouvelle));
  history.replaceState(null, '', `?regarder=${code}`);
  afficherPartieEnLigne();
}

/** Mise à jour reçue du serveur (coup d'un autre joueur, message rapide, revanche…). */
function traiterMiseAJour(nouvelle) {
    if (!session || session.mode !== 'ligne' || nouvelle.code !== session.partie.code) return;
    if (nouvelle.reaction && nouvelle.reaction.n !== session.reactionVue) {
      session.reactionVue = nouvelle.reaction.n;
      montrerReaction(nouvelle.reaction);
    }
    if (nouvelle.revanche && nouvelle.revanche !== session.partie.revanche) {
      session.partie = { ...session.partie, revanche: nouvelle.revanche };
      if (session.etat && session.etat.phase === 'fini') dessinerJeu();
    }
    // Mon propre coup qui revient du serveur : rien à rejouer, on garde juste la version
    if (session.envoi && nouvelle.etat && nouvelle.etat.numero <= session.envoi.numero && nouvelle.statut !== 'attente') {
      if (nouvelle.version > session.partie.version) session.partie = { ...nouvelle, etat: session.partie.etat };
      return;
    }
    // Pendant une animation, on garde la mise à jour la plus récente pour juste après
    if (animation) { session.enAttente = nouvelle; return; }
    const changementStatut = nouvelle.statut !== session.partie.statut;
    const plusRecente = nouvelle.version > session.partie.version ||
      (nouvelle.statut === 'attente' && JSON.stringify(nouvelle.joueurs) !== JSON.stringify(session.partie.joueurs));
    if (!plusRecente && !changementStatut) return;
    const avant = session.etat;
    session.partie = nouvelle;
    const e = nouvelle.etat;
    if (e && e.phase !== 'fini' && e.tour === session.place && (!avant || avant.tour !== session.place)) {
      signalerMonTour(nouvelle.code);
    }
    if (nouvelle.statut !== 'attente' && avant && nouvelle.etat) montrer(avant, nouvelle.etat);
    else {
      session.etat = nouvelle.etat;
      afficherPartieEnLigne();
    }
}

function lienPartie() {
  return `${location.origin}${location.pathname}?code=${session.partie.code}`;
}

function afficherPartieEnLigne() {
  const p = session.partie;
  if (p.statut === 'attente') {
    aller('salon');
    $('salon-code').textContent = p.code;
    $('salon-joueurs').innerHTML = '';
    p.joueurs.forEach((j, i) =>
      $('salon-joueurs').append(el('li', {}, el('span', { class: 'pastille', style: `background:${COULEURS[i].code}` }),
        nomAffiche(j.nom), i === session.place ? t('toi') : '', i === 0 ? t('createur') : '')));
    $('salon-regles').innerHTML = '';
    resumeReglesTraduit(p.regles, t).forEach((l) => $('salon-regles').append(el('li', {}, l)));
    const createur = session.place === 0;
    $('btn-demarrer').hidden = !createur;
    $('btn-demarrer').disabled = p.joueurs.length < 2;
    message('salon-message', createur
      ? (p.joueurs.length < 2 ? t('salonPeu') : t('salonPrets', { n: p.joueurs.length }))
      : t('salonAttente'));
    afficherAmisSalon();
    placerZonePartie();
    return;
  }
  dessinerJeu();
}

$('btn-copier').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lienPartie());
    message('salon-message', t('lienCopie'));
  } catch {
    message('salon-message', lienPartie());
  }
});
$('btn-partager').addEventListener('click', async () => {
  const texte = t('invitation', { code: session.partie.code });
  if (navigator.share) {
    try { await navigator.share({ title: 'Thaayam', text: texte, url: lienPartie() }); } catch { /* annulé */ }
  } else {
    $('btn-copier').click();
  }
});
$('btn-demarrer').addEventListener('click', async () => {
  $('btn-demarrer').disabled = true;
  try {
    const api = await obtenirEnLigne();
    const p = await api.lire(session.partie.code);
    await api.demarrer(p, session.jeton);
    session.partie = await api.lire(p.code);
    session.etat = session.partie.etat;
    afficherPartieEnLigne();
  } catch (e) {
    message('salon-message', traduireErreur(e.message, t), true);
    $('btn-demarrer').disabled = false;
  }
});

// ---------------------------------------------------------------- discussion et appels (en ligne)
const EMOJIS = ['😀', '😂', '😍', '😎', '😮', '😢', '😡', '👍', '👏', '🔥', '🎉', '🙏', '💪', '❤️'];
const EMOJI_SEUL = /^(\p{Extended_Pictographic}|\p{Emoji_Modifier}|️|‍){1,8}$/u;
let discussion = { arret: null, messages: [] };
let appel = null;
let canalAppel = null;

/** Discussion et appels apparaissent dans le salon d'attente, puis sous le plateau pendant la partie. */
function placerZonePartie() {
  const zone = $('zone-partie-ligne');
  const enLigne = session && session.mode === 'ligne' && !session.spectateur;
  zone.hidden = !enLigne;
  if (!enLigne) return;
  if (session.partie.statut === 'attente') {
    if (zone.parentElement !== $('ecran-salon')) $('ecran-salon').append(zone);
  } else if (zone.previousElementSibling !== $('jeu-message')) {
    $('jeu-message').after(zone);
  }
}

function nomDeLaPlace(place) {
  const j = (session.etat && session.etat.joueurs[place]) || session.partie.joueurs[place];
  return j ? nomAffiche(j.nom) : '?';
}

async function demarrerPartieSociale(code) {
  arreterPartieSociale();
  discussion = { arret: null, messages: [] };
  redessinerMessages();
  const s0 = session;
  try {
    const api = await obtenirEnLigne();
    if (session !== s0) return;
    discussion.arret = api.suivreMessages(code, (m) => ajouterMessage(m, true));
    (await api.messages(code)).forEach((m) => ajouterMessage(m, false));
    canalAppel = api.canalAppel(code, (m) => { if (appel) appel.recevoir(m); });
    appel = creerAppel({ canal: canalAppel, place: session.place, nom: nomDeLaPlace(session.place), surChange: dessinerAppel,
      surSonnerie: montrerSonnerie, serveurs: () => api.serveursAppel(code, session.jeton) });
  } catch { /* hors ligne */ }
  dessinerAppel();
}

function arreterPartieSociale() {
  if (discussion.arret) discussion.arret();
  discussion.arret = null;
  if (appel) appel.raccrocher();
  if (canalAppel) canalAppel.arreter();
  appel = null;
  canalAppel = null;
  montrerSonnerie(null);
  document.querySelectorAll('#appel-videos video').forEach((v) => { v.srcObject = null; });
  $('appel-videos').innerHTML = '';
}

function ajouterMessage(m, nouveau) {
  if (discussion.messages.some((x) => x.id === m.id)) return;
  discussion.messages.push(m);
  discussion.messages.sort((a, b) => a.id - b.id);
  redessinerMessages();
  if (!nouveau) return;
  if (EMOJI_SEUL.test(m.texte)) lancerEmojiVolant(m.texte);
  if (session && m.place !== session.place) vibrer(30);
}

function redessinerMessages() {
  const liste = $('messages');
  liste.innerHTML = '';
  if (!discussion.messages.length) {
    liste.append(el('li', { class: 'vide' }, t('aucunMessage')));
    return;
  }
  discussion.messages.forEach((m) => {
    const moi = session && m.place === session.place;
    const couleur = COULEURS[m.place] ? COULEURS[m.place].code : '';
    liste.append(el('li', { class: `${moi ? 'moi' : ''}${EMOJI_SEUL.test(m.texte) ? ' emoji-seul' : ''}` },
      el('span', { class: 'auteur', style: `color:${couleur}` }, moi ? t('moi') : nomDeLaPlace(m.place)),
      el('span', { class: 'texte' }, m.texte)));
  });
  liste.scrollTop = liste.scrollHeight;
}

function lancerEmojiVolant(texte) {
  const zone = $('emojis-volants');
  for (let k = 0; k < 3; k++) {
    const e = el('span', { class: 'emoji-volant', style: `left:${10 + Math.random() * 75}%;animation-delay:${k * 0.25}s` }, texte);
    zone.append(e);
    setTimeout(() => e.remove(), 3400);
  }
}

async function envoyerMessage(texte) {
  if (!session || session.mode !== 'ligne' || !texte.trim()) return false;
  try {
    await (await obtenirEnLigne()).ecrire(session.partie.code, session.jeton, texte);
    message('message-discussion', '');
    return true;
  } catch (e) {
    message('message-discussion', traduireErreur(e.message, t), true);
    return false;
  }
}
EMOJIS.forEach((e) => $('emojis').append(el('button', { type: 'button', 'aria-label': e, onclick: () => envoyerMessage(e) }, e)));
$('form-message').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const champ = $('champ-message');
  if (await envoyerMessage(champ.value)) champ.value = '';
});

/** Tuiles vidéo (ou avatar pour un appel vocal) et boutons de l'appel. */
function dessinerAppel() {
  const possible = appelsPossibles();
  const a = appel ? appel.etat : null;
  const actif = !!(a && a.actif);
  $('appel-depart').hidden = actif || !possible;
  $('appel-en-cours').hidden = !actif;
  if (!possible) message('message-appel', t('appelIndispo'), true);
  if (!actif) {
    document.querySelectorAll('#appel-videos video').forEach((v) => { v.srcObject = null; });
    $('appel-videos').innerHTML = '';
    $('appel-attente').hidden = true;
    return;
  }
  $('btn-micro').textContent = a.micro ? t('micOui') : t('micNon');
  $('btn-camera').textContent = a.camera ? t('camOui') : t('camNon');
  $('btn-camera').hidden = !a.video;
  $('appel-attente').hidden = [...a.pairs.values()].some((p) => p.flux);
  const tuiles = [{ cle: 'moi', place: session.place, flux: a.local, moi: true }];
  a.pairs.forEach((p, place) => { if (p.flux) tuiles.push({ cle: `p${place}`, place, flux: p.flux }); });
  const zone = $('appel-videos');
  // On garde les tuiles existantes (sinon la vidéo clignote à chaque mise à jour)
  [...zone.children].forEach((x) => { if (!tuiles.some((tu) => tu.cle === x.dataset.cle)) x.remove(); });
  tuiles.forEach((tu) => {
    let tuile = zone.querySelector(`[data-cle="${tu.cle}"]`);
    if (!tuile) {
      const video = el('video', { autoplay: true, playsinline: true });
      video.muted = !!tu.moi; // on ne s'entend pas soi-même
      tuile = el('div', { class: `tuile${tu.moi ? ' moi' : ''}`, 'data-cle': tu.cle }, video,
        el('div', { class: 'avatar' }), el('span', { class: 'nom-tuile' }));
      zone.append(tuile);
    }
    const video = tuile.querySelector('video');
    if (video.srcObject !== tu.flux) video.srcObject = tu.flux;
    const avecImage = tu.flux.getVideoTracks().some((p) => p.enabled && p.readyState === 'live') && (!tu.moi || a.camera);
    video.style.visibility = avecImage ? 'visible' : 'hidden';
    const couleur = COULEURS[tu.place] ? COULEURS[tu.place].code : '#555';
    const avatar = tuile.querySelector('.avatar');
    avatar.hidden = avecImage;
    avatar.style.background = couleur;
    avatar.textContent = (tu.moi ? t('moi') : nomDeLaPlace(tu.place)).slice(0, 1).toUpperCase();
    tuile.querySelector('.nom-tuile').textContent = tu.moi ? t('moi') : nomDeLaPlace(tu.place);
  });
}

let sonnerieActuelle = null;
function montrerSonnerie(s) {
  sonnerieActuelle = s;
  $('sonnerie').hidden = !s;
  if (!s) return;
  const nom = s.de !== undefined && session ? nomDeLaPlace(s.de) : s.nom;
  $('sonnerie-texte').textContent = s.enCours ? t('enAppel', { nom }) : s.video ? t('tAppelleVideo', { nom }) : t('tAppelle', { nom });
  if (!s.enCours) sons.tour();
}

/** Le jeu demande d'abord l'accord du joueur, puis le navigateur demande l'autorisation du micro (et de la caméra). */
async function entrerDansAppel(video, accepter) {
  if (!appel) return;
  if (!appelsPossibles()) return message('message-appel', t('appelIndispo'), true);
  if (!window.confirm(video ? t('confirmerCamera') : t('confirmerMicro'))) return;
  message('message-appel', '');
  try {
    if (accepter) await appel.accepter(video);
    else await appel.demarrer(video);
  } catch {
    message('message-appel', t('appelPermission'), true);
    montrerSonnerie(null);
  }
}
$('btn-appel-vocal').addEventListener('click', () => entrerDansAppel(false, false));
$('btn-appel-video').addEventListener('click', () => entrerDansAppel(true, false));
$('btn-accepter').addEventListener('click', () => entrerDansAppel(false, true));
$('btn-accepter-video').addEventListener('click', () => entrerDansAppel(true, true));
$('btn-refuser').addEventListener('click', () => { if (appel) appel.refuser(); else montrerSonnerie(null); });
$('btn-raccrocher').addEventListener('click', () => { if (appel) appel.raccrocher(); });
$('btn-micro').addEventListener('click', () => { if (appel) appel.basculerMicro(); });
$('btn-camera').addEventListener('click', () => { if (appel) appel.basculerCamera(); });

// ---------------------------------------------------------------- jeu
let occupe = false;
let animation = false;
let voirTrajet = false;

function jePeuxJouer() {
  const e = session && session.etat;
  if (!e || e.phase === 'fini' || occupe || animation) return false;
  if (session.mode === 'local') return !e.joueurs[e.tour].ordi;
  if (session.mode === 'probleme') return !session.resultat && e.phase === 'deplacer';
  if (session.mode === 'tuto') return session.statut === 'en_cours' && e.tour === 0;
  return e.tour === session.place;
}

// ---------------------------------------------------------------- problèmes du jour
let cacheProblemes = null; // { jour, liste }
function chargerProblemes() {
  const jour = jourDe();
  if (cacheProblemes && cacheProblemes.jour === jour) return cacheProblemes;
  try {
    const garde = JSON.parse(memoire.lire('thaayam:problemes') || 'null');
    if (garde && garde.jour === jour && Array.isArray(garde.liste) && garde.liste.length) { cacheProblemes = garde; return garde; }
  } catch { /* abîmé */ }
  cacheProblemes = { jour, liste: problemesDuJour(jour) };
  memoire.ecrire('thaayam:problemes', JSON.stringify(cacheProblemes));
  return cacheProblemes;
}

function ouvrirProbleme(index) {
  const c = chargerProblemes();
  if (!c.liste.length) return;
  const i = Math.max(0, Math.min(c.liste.length - 1, index));
  session = { mode: 'probleme', jour: c.jour, liste: c.liste, index: i, etat: JSON.parse(JSON.stringify(c.liste[i].etat)), resultat: null };
  aller('jeu');
  dessinerJeu();
}

/** Texte de l'encadré du problème : consigne, puis résultat et explication. */
function texteProbleme() {
  const p = session.liste[session.index];
  const nom = nomAffiche(p.etat.joueurs[p.joueur].nom);
  const r = session.resultat;
  if (!r) {
    const fait = lireProgression().problemes.faits[p.id];
    return t('pbConsigne', { nom }) + (fait !== undefined ? ` ${t('pbDejaFait')}` : '');
  }
  const gain = session.gainProbleme;
  let txt = r.bon ? t('pbBravo') : t('pbRate');
  if (r.bon && gain && gain.xp) txt += ` (+${gain.xp} XP)`;
  if (!r.bon && r.analyse && r.analyse.motif) txt += ` ${t(r.analyse.motif, { v: r.analyse.valeur })}`;
  if (gain) {
    gain.defis.forEach((d) => { txt += ` ${t('gainDefi', { nom: t(d) })}`; });
    gain.trophees.forEach((x) => { txt += ` ${t('gainTrophee', { nom: t(x) })}`; });
  }
  return txt;
}

function dessinerProbleme(etat, g) {
  const actif = session && session.mode === 'probleme';
  $('probleme').hidden = !actif;
  if (!actif) return;
  const p = session.liste[session.index];
  $('probleme-titre').textContent = `${t('pbTitre')} · ${session.index + 1} / ${session.liste.length}`;
  $('probleme-texte').textContent = texteProbleme();
  $('probleme').className = `guide${session.resultat ? (session.resultat.bon ? ' pb-bon' : ' pb-rate') : ''}`;
  $('btn-pb-solution').hidden = !(session.resultat && !session.resultat.bon) || session.solutionVue;
  $('btn-pb-suivant').hidden = !session.resultat;
  $('btn-pb-suivant').textContent = session.index + 1 < session.liste.length ? t('pbSuivant') : t('retour');
  // Après une erreur : le meilleur coup en vert sur l'état de départ
  if (session.solutionVue && p.meilleur) {
    const z = zoneCase(g, 100);
    const couche = $('plateau')._mobile || $('plateau');
    [p.meilleur.depuis, p.meilleur.vers].forEach((pos, k) => {
      if (pos < 0) return;
      const c = z(cle(g.chemins[p.joueur][pos]));
      svg('circle', { cx: c.x + c.w / 2, cy: c.y + c.w / 2, r: c.w / 2 - 8, fill: k ? 'none' : 'rgba(46,204,113,0.18)',
        stroke: '#2ecc71', 'stroke-width': 7, 'stroke-dasharray': k ? '10 8' : '' }, couche);
    });
  }
}
$('btn-problemes').addEventListener('click', () => {
  const b = $('btn-problemes');
  b.disabled = true;
  b.textContent = t('pbChargement');
  // Laisse le bouton se redessiner avant le calcul (environ 1 seconde)
  setTimeout(() => {
    try {
      const c = chargerProblemes();
      const faits = lireProgression().problemes.faits;
      const premier = c.liste.findIndex((p) => !(p.id in faits));
      ouvrirProbleme(premier < 0 ? 0 : premier);
    } finally {
      b.disabled = false;
      b.textContent = t('pbTitre');
    }
  }, 30);
});
$('btn-pb-suivant').addEventListener('click', () => {
  if (!session || session.mode !== 'probleme') return;
  if (session.index + 1 < session.liste.length) ouvrirProbleme(session.index + 1);
  else { session = null; aller('accueil'); afficherAccueil(); }
});
$('btn-pb-solution').addEventListener('click', () => {
  if (!session || session.mode !== 'probleme') return;
  // Remet la position de départ et montre le meilleur coup
  session.etat = JSON.parse(JSON.stringify(session.liste[session.index].etat));
  session.solutionVue = true;
  dessinerJeu();
});

// L'ordinateur joue tout seul, avec une petite pause pour qu'on suive.
let minuteurOrdi = null;
function faireJouerOrdi() {
  clearTimeout(minuteurOrdi);
  const e = session && session.etat;
  if (!e || animation || session.mode !== 'local' || e.phase === 'fini' || !e.joueurs[e.tour].ordi) return;
  minuteurOrdi = setTimeout(() => {
    const s = session && session.etat;
    if (s !== e) return; // la partie a changé entre-temps
    if (e.phase === 'lancer') {
      secouerDes();
      appliquer(e.partieDuJour ? lancerDuJour(e) : lancer(e, tirageAleatoire()));
    } else {
      const coup = e.partieDuJour ? coupOrdiDuJour(e) : choisirCoup(e);
      if (coup) appliquer(jouer(e, coup.pion, !!coup.groupe, coup.ival));
    }
  }, e.phase === 'lancer' ? 450 : 550);
}

function secouerDes() {
  $('des').classList.remove('secoue');
  void $('des').offsetWidth;
  $('des').classList.add('secoue');
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const RYTHME_DES = [80, 90, 100, 115, 130, 150, 175, 205, 240];
/** Les dés roulent un instant (faces au hasard) avant de montrer le vrai lancer. */
async function roulerDes(etat) {
  const zone = $('des');
  const l = etat.dernierLancer;
  if (!l) return;
  const d = etat.regles.des;
  zone.classList.add('roule');
  // Les faces changent de plus en plus lentement, comme de vrais dés qui s'arrêtent (≈ 1,2 s)
  for (const ms of RYTHME_DES) {
    zone.innerHTML = '';
    if (d.type === 'cauris') l.detail.forEach(() => zone.append(cauri(Math.random() < 0.5)));
    else if (d.type === 'de6') l.detail.forEach(() => zone.append(deCube(1 + Math.floor(Math.random() * 6))));
    else l.detail.forEach(() => zone.append(deLong(d.faces[Math.floor(Math.random() * d.faces.length)])));
    await pause(ms);
  }
  zone.classList.remove('roule');
}

/** Éclat lumineux sur une case (pion mangé, pion arrivé), effacé après l'animation. */
function eclat(k, couleur) {
  if (!session) return;
  session.eclat = { k, couleur };
  setTimeout(() => {
    if (session && session.eclat && session.eclat.k === k) {
      session.eclat = null;
      if (!animation && !$('ecran-jeu').hidden) dessinerJeu();
    }
  }, 700);
}

/**
 * Passe de l'état `ancien` à `nouveau` : les dés roulent, le pion déplacé avance
 * case par case en sautillant, puis sons, vibrations et éclats.
 */
async function montrer(ancien, nouveau) {
  const nouveauCoup = ancien && nouveau && nouveau.numero > ancien.numero;
  if (!nouveauCoup) {
    session.etat = nouveau;
    dessinerJeu();
    return;
  }
  const g = geometrie(nouveau.regles, nouveau.joueurs.length);
  const s0 = session;
  const dc = nouveau.dernierCoup;
  const coupJoue = dc && JSON.stringify(dc) !== JSON.stringify(ancien.dernierCoup);
  const nouveauLancer = nouveau.dernierLancer && JSON.stringify(nouveau.dernierLancer) !== JSON.stringify(ancien.dernierLancer);
  animation = true;
  try {
    if (nouveauLancer && !coupJoue) {
      sons.des();
      await roulerDes(nouveau);
      const l = nouveau.dernierLancer;
      if (session === s0 && (nomLancer(nouveau.regles, l) === 'Kaapal' || l.valeur <= 0)) {
        sons.kaapal();
        $('des').classList.remove('secoue');
        void $('des').offsetWidth; // relance l'animation
        $('des').classList.add('secoue');
      }
    }
    if (coupJoue && dc.depuis >= 0 && session === s0) {
      // Le pion glisse de case en case (animation fluide, sans redessiner le plateau)
      const bouges = dc.groupe || [dc.pion];
      const vue = JSON.parse(JSON.stringify(ancien));
      vue.lancer = null;
      s0.masques = new Set(bouges.map((i) => `${dc.joueur}:${i}`));
      session.etat = vue;
      dessinerJeu();
      // Pions coupés sur la case d'arrivée : ils repartent au centre en s'envolant
      const victimes = [];
      nouveau.joueurs.forEach((j, ij) => {
        if (ij === dc.joueur) return;
        const parti = ancien.joueurs[ij].pions.map((p, ip) => (p >= 0 && j.pions[ip] === -1 ? ip : -1)).filter((ip) => ip >= 0);
        if (parti.length) victimes.push({ joueur: ij, pions: parti, depuis: ancien.joueurs[ij].pions[parti[0]], couleur: ancien.joueurs[ij].couleur });
      });
      const disque = await glisser(g, dc.joueur, [dc.depuis, ...etapesCoup(g, dc.depuis, dc.vers)], ancien.joueurs[dc.joueur].couleur, bouges.length, { garder: victimes.length > 0 });
      if (victimes.length && session === s0) {
        sons.capture();
        s0.captureJouee = true;
        victimes.forEach((v) => v.pions.forEach((ip) => s0.masques.add(`${v.joueur}:${ip}`)));
        dessinerJeu();
        await Promise.all(victimes.map((v) => glisser(g, v.joueur, [v.depuis, g.arrivee], v.couleur, v.pions.length, { duree: 520, son: false, envol: true })));
      }
      if (disque && disque.remove) disque.remove();
      s0.masques = null;
    }
  } finally {
    animation = false; // toujours, même si la partie a été quittée pendant l'animation
  }
  if (session !== s0) return;
  session.etat = nouveau;
  const captureJouee = s0.captureJouee;
  s0.captureJouee = false;
  if (coupJoue) {
    const capturesAvant = ancien.joueurs.reduce((s, j) => s + j.captures, 0);
    const capturesApres = nouveau.joueurs.reduce((s, j) => s + j.captures, 0);
    const k = cle(g.chemins[dc.joueur][dc.vers]);
    if (nouveau.phase === 'fini') {
      sons.victoire(); eclat(k, '#ffd54a');
      // Confettis si un joueur de cet appareil (ou son équipe) a gagné
      if ([...joueursDeCetAppareil(nouveau)].some((i) => aGagne(nouveau, i))) confettis();
    }
    else if (capturesApres > capturesAvant) { if (!captureJouee) sons.capture(); eclat(k, '#ff4d4d'); }
    else if (dc.vers === g.arrivee) { sons.arrivee(); eclat(k, '#ffd54a'); }
    else if (dc.depuis === -1) sons.entree();
    else sons.pas();
  }
  // Contre l'ordinateur : petit signal quand c'est de nouveau à un humain de jouer
  if (session.mode === 'local' && nouveau.phase !== 'fini' && nouveau.tour !== ancien.tour &&
    !nouveau.joueurs[nouveau.tour].ordi && ancien.joueurs[ancien.tour].ordi) sons.tour();
  dessinerJeu();
  // Une mise à jour est arrivée pendant l'animation : on la traite maintenant
  if (session.enAttente) {
    const suivante = session.enAttente;
    session.enAttente = null;
    traiterMiseAJour(suivante);
  }
}

/** Pluie de confettis sur tout l'écran (≈ 3 secondes), sauf si l'appareil demande moins d'animations. */
function confettis() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const couche = el('div', { class: 'confettis', 'aria-hidden': 'true' });
  const couleurs = ['#ffd54a', '#ff4d6d', '#5fd4ff', '#7dff8a', '#c77dff', '#ff9f43'];
  for (let i = 0; i < 70; i++) {
    const c = el('i');
    c.style.cssText = `left:${Math.random() * 100}%;background:${couleurs[i % couleurs.length]};` +
      `animation-delay:${(Math.random() * 0.8).toFixed(2)}s;animation-duration:${(2 + Math.random() * 1.4).toFixed(2)}s;` +
      `--d:${Math.round(Math.random() * 160 - 80)}px;--r:${Math.round(Math.random() * 720)}deg`;
    couche.append(c);
  }
  document.body.append(couche);
  setTimeout(() => couche.remove(), 4000);
}

/**
 * Fait glisser un pion (ou un groupe) par les cases `positions` de son chemin.
 * Animation confiée au navigateur (carte graphique) : fluide même sur un petit téléphone.
 */
const PAS_MS = 125;
function glisser(g, joueur, positions, couleur, nombre, { garder = false, duree = null, son = true, envol = false } = {}) {
  const racine = $('plateau');
  const couche = racine._glisse; // groupe tourné comme le plateau : sert à convertir les positions
  const conteneur = racine.parentElement;
  if (!couche || positions.length < 2 || !couche.getScreenCTM) return Promise.resolve();
  const zone = zoneCase(g, 100);
  const T = themePlateau(themeChoisi());
  const ctm = couche.getScreenCTM();
  const boite = conteneur.getBoundingClientRect();
  const echelle = Math.hypot(ctm.a, ctm.b);
  // Positions à l'écran (en pixels, dans la zone du plateau), plateau tourné compris
  const pts = positions.map((p) => {
    const z = zone(cle(g.chemins[joueur][p]));
    const pt = new DOMPoint(z.x + z.w / 2, z.y + z.w / 2).matrixTransform(ctm);
    return [pt.x - boite.left, pt.y - boite.top];
  });
  const d = 68 * echelle;
  // Le pion qui glisse est un disque posé au-dessus du dessin : le téléphone le déplace sans repeindre le plateau
  const pion = document.createElement('div');
  pion.className = 'pion-glisse';
  pion.style.cssText = `width:${d}px;height:${d}px;margin:${-d / 2}px 0 0 ${-d / 2}px;background:${couleur};` +
    `border:${Math.max(1.5, 3 * echelle)}px solid ${T.pionTrait};transform:translate(${pts[0][0]}px,${pts[0][1]}px)`;
  if (nombre > 1) pion.textContent = `×${nombre}`;
  conteneur.append(pion);
  const total = duree || PAS_MS * (pts.length - 1);
  const sonsPas = son ? pts.slice(1).map((_, i) => setTimeout(() => sons.pas(), PAS_MS * (i + 1))) : [];
  // garder : le disque reste affiché à l'arrivée (le code appelant l'enlèvera), renvoyé par la promesse
  const fin = () => { sonsPas.forEach(clearTimeout); if (!garder) pion.remove(); return pion; };
  const images = [];
  if (envol) {
    // Pion coupé : il s'envole en tournoyant vers le centre, en grossissant puis en rapetissant
    const [[x1, y1], [x2, y2]] = [pts[0], pts[pts.length - 1]];
    images.push({ transform: `translate(${x1}px,${y1}px) scale(1) rotate(0deg)`, offset: 0 },
      { transform: `translate(${(x1 + x2) / 2}px,${(y1 + y2) / 2 - 30 * echelle * 4}px) scale(1.5) rotate(200deg)`, offset: 0.5, easing: 'ease-in' },
      { transform: `translate(${x2}px,${y2}px) scale(0.6) rotate(400deg)`, offset: 1 });
  } else pts.forEach(([x, y], i) => {
    images.push({ transform: `translate(${x}px,${y}px) scale(1)`, offset: i / (pts.length - 1), easing: 'ease-in-out' });
    if (i < pts.length - 1) {
      const [x2, y2] = pts[i + 1];
      images.push({ transform: `translate(${(x + x2) / 2}px,${(y + y2) / 2}px) scale(1.18)`, offset: (i + 0.5) / (pts.length - 1), easing: 'ease-in-out' });
    }
  });
  const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof pion.animate !== 'function' || reduit) return pause(reduit ? 0 : total).then(fin);
  const a = pion.animate(images, { duration: total, fill: 'forwards' });
  return a.finished.then(fin, fin);
}

async function appliquer(nouvelEtat) {
  const avant = session.etat;
  if (session.mode === 'local') {
    await montrer(avant, nouvelEtat);
    return;
  }
  if (session.mode === 'tuto') {
    const s0 = session;
    await montrer(avant, nouvelEtat);
    if (session !== s0) return;
    s0.statut = etatLecon(s0.etat);
    if (s0.statut === 'reussi') {
      memoire.ecrire(CLE_TUTO, JSON.stringify(noterLecon(lireTutoriel(), s0.lecon)));
      parler(t(`${LECONS[s0.lecon].cle}Fin`));
    } else if (s0.statut === 'rate') parler(t('tuRate'));
    dessinerJeu();
    return;
  }
  if (session.mode === 'probleme') {
    const s0 = session;
    const p = s0.liste[s0.index];
    const r = verifierProbleme(p, nouvelEtat);
    s0.resultat = r;
    const jour = s0.jour;
    const g = noterProbleme(lireProgression(), p.id, jour, r.bon);
    memoire.ecrire('thaayam:progression', JSON.stringify(g.progression));
    s0.gainProbleme = g.gain;
    await montrer(avant, nouvelEtat);
    if (session === s0) parler(texteProbleme());
    return;
  }
  occupe = true;
  const ancien = session.partie;
  // Le coup part au serveur tout de suite, pendant que le pion avance à l'écran
  session.envoi = nouvelEtat;
  const envoi = obtenirEnLigne().then((api) => api.envoyer(ancien.code, session.jeton, ancien.version, nouvelEtat));
  envoi.catch(() => {});
  await montrer(avant, nouvelEtat);
  try {
    const v = await envoi;
    if (v >= session.partie.version) {
      session.partie = { ...session.partie, etat: nouvelEtat, version: v, statut: nouvelEtat.phase === 'fini' ? 'finie' : 'en_cours' };
    }
    message('jeu-message', '');
  } catch (e) {
    message('jeu-message', traduireErreur(e.message, t), true);
    try {
      const api = await obtenirEnLigne();
      session.partie = await api.lire(ancien.code);
      session.etat = session.partie.etat;
    } catch { /* hors ligne */ }
  } finally {
    if (session) session.envoi = null;
    occupe = false;
    dessinerJeu();
  }
}

function tirageAleatoire() {
  if (window.crypto && crypto.getRandomValues) {
    const t = new Uint32Array(1);
    return () => { crypto.getRandomValues(t); return t[0] / 4294967296; };
  }
  return Math.random;
}

$('btn-lancer').addEventListener('click', () => {
  if (!jePeuxJouer() || session.etat.phase !== 'lancer') return;
  secouerDes();
  appliquer(session.etat.partieDuJour ? lancerDuJour(session.etat)
    : lancer(session.etat, tirageAleatoire(), session.mode === 'tuto' ? lancerTutoriel(session.etat)
      : session.guide ? lancerGuide(session.etat) : null));
});
$('btn-entrer').addEventListener('click', () => {
  const coup = coupsPossibles(session.etat).find((c) => c.depuis === -1 && !c.groupe && (c.ival == null || c.ival === session.ival));
  if (coup && jePeuxJouer()) appliquer(jouer(session.etat, coup.pion, false, coup.ival));
});
$('btn-entrer-groupe').addEventListener('click', () => {
  const coup = coupsPossibles(session.etat).find((c) => c.groupe && (c.ival == null || c.ival === session.ival));
  if (coup && jePeuxJouer()) appliquer(jouer(session.etat, coup.pion, true, coup.ival));
});
$('btn-quitter').addEventListener('click', () => {
  arreterSuivi();
  clearTimeout(minuteurOrdi);
  session = null;
  history.replaceState(null, '', location.pathname);
  aller('accueil');
  afficherAccueil();
});
$('btn-regles-jeu').addEventListener('click', () => { $('jeu-regles').hidden = !$('jeu-regles').hidden; });
$('btn-rejouer').addEventListener('click', () => {
  const e = session && session.etat;
  if (!e || session.mode !== 'local') return;
  session.etat = session.guide ? nouvellePartieGuidee(pseudo())
    : e.partieDuJour ? nouvellePartieJour()
    : e.campagne ? nouvellePartieCampagne(e.campagne, e.joueurs[0].nom)
    : nouvellePartie(e.regles, e.joueurs.map((j) => ({ nom: j.nom, ordi: j.ordi || false, ...(j.style ? { style: j.style } : {}) })));
  session.statsNotees = null;
  dessinerJeu();
});
$('btn-revoir').addEventListener('click', () => { if (session && session.etat) ouvrirRevoir(session.etat, 'jeu'); });
// Partager une partie terminée : lien « ?revoir=CODE » pour la revoir coup par coup (avec l'analyse)
$('btn-partager-partie').addEventListener('click', async () => {
  const b = $('btn-partager-partie');
  if (!session || !session.etat) return;
  b.disabled = true;
  try {
    const nom = pseudo() || nomAffiche(session.etat.joueurs[0].nom);
    const code = await (await obtenirEnLigne()).partager(session.etat, nom);
    const lien = `${location.origin}${location.pathname}?revoir=${code}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Thaayam', text: t('ptTexte'), url: lien }); } catch { /* annulé */ }
    } else {
      try { await navigator.clipboard.writeText(`${t('ptTexte')} ${lien}`); message('jeu-message', t('ptCopie')); } catch { message('jeu-message', lien); }
    }
  } catch (e) {
    message('jeu-message', traduireErreur(e.message, t), true);
  } finally { b.disabled = false; }
});
$('btn-regarder-code').addEventListener('click', async () => {
  const code = $('code-rejoindre').value.trim().toUpperCase();
  if (!code) return message('message-accueil', t('errCode'), true);
  try { await ouvrirSpectateur(code); } catch (e) { message('message-accueil', traduireErreur(e.message, t), true); }
});
$('btn-son').addEventListener('click', () => { basculerSon(); majBoutonSon(); });
$('btn-vibr').addEventListener('click', () => { basculerVibrations(); majBoutonVibr(); });
function majBoutonVibr() {
  $('btn-vibr').textContent = vibrationsActives() ? t('vibrOui') : t('vibrNon');
  $('btn-vibr').hidden = !('vibrate' in navigator);
}
majBoutonVibr();
$('btn-trajet').addEventListener('click', () => {
  voirTrajet = !voirTrajet;
  majBoutonTrajet();
  dessinerJeu();
});
function majBoutonTrajet() { $('btn-trajet').textContent = voirTrajet ? t('cacherTrajet') : t('voirTrajet'); }
function majBoutonSon() { $('btn-son').textContent = sonActif() ? t('son') : t('muet'); }
majBoutonSon();
majBoutonTrajet();

/** Lancers cumulés : valeurs gardées (pendant les relances) puis valeurs à jouer (à choisir). */
function dessinerReserve(etat, coups) {
  const zone = $('reserve');
  const r = Array.isArray(etat.reserve) && etat.phase !== 'fini' ? etat.reserve : [];
  const cleR = `${t.langue}|${etat.numero}|${etat.phase}|${JSON.stringify(r.map((x) => x.valeur))}|${session.ival}|${coups.length}`;
  if (zone.dataset.cle === cleR) return;
  zone.dataset.cle = cleR;
  zone.hidden = !(r.length > 1 || (r.length && etat.phase === 'lancer'));
  if (zone.hidden) return;
  zone.replaceChildren(el('span', { class: 'titre-reserve' }, t(etat.phase === 'lancer' ? 'valeursGardees' : 'valeursAJouer')));
  r.forEach((x, i) => {
    const nom = nomLancer(etat.regles, x);
    if (etat.phase !== 'deplacer' || !coups.length) { zone.append(el('span', { class: 'valeur-reserve' }, nom)); return; }
    const b = el('button', { class: `valeur-reserve${i === session.ival ? ' choisie' : ''}`, 'aria-pressed': String(i === session.ival) }, nom);
    b.disabled = !coups.some((c) => c.ival === i);
    b.addEventListener('click', () => { session.ival = i; dessinerJeu(); });
    zone.append(b);
  });
}

function dessinerDes(etat, zone = $('des')) {
  zone.innerHTML = '';
  // Lancers cumulés : les dés montrent toujours le dernier lancer
  const l = (Array.isArray(etat.reserve) ? etat.dernierLancer : etat.lancer) || etat.dernierLancer;
  if (!l) {
    zone.append(el('span', { class: 'attenue' }, t('lanceLesDes')));
    return;
  }
  if (!etat.lancer) zone.append(el('span', { class: 'attenue petit' }, t('dernierLancer', { nom: nomAffiche(etat.joueurs[l.joueur].nom) })));
  if (etat.regles.des.type === 'cauris') {
    l.detail.forEach((ouvert) => zone.append(cauri(ouvert)));
  } else if (etat.regles.des.type === 'de6') {
    l.detail.forEach((f) => zone.append(deCube(f)));
  } else {
    l.detail.forEach((f) => zone.append(deLong(f)));
  }
  zone.append(el('span', { class: 'valeur' }, nomLancer(etat.regles, l)));
}

/** Dé classique vu de dessus : 1 à 6 points placés comme sur un vrai dé. */
const POINTS_DE6 = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function deCube(valeur) {
  const d = el('div', { class: 'de-cube', 'aria-label': String(valeur) });
  for (let i = 0; i < 9; i++) d.append(el('span', { class: (POINTS_DE6[valeur] || []).includes(i) ? 'point' : '' }));
  return d;
}

/** Dé long (dayakattai) vu de dessus : une face avec 0 à 3 points. */
function deLong(points) {
  const d = el('div', { class: 'de-long', 'aria-label': String(points) });
  if (points > 3) d.append(String(points));
  else for (let i = 0; i < points; i++) d.append(el('span', { class: 'point' }));
  return d;
}

function cauri(ouvert) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 30 40');
  s.setAttribute('width', '28');
  s.setAttribute('height', '38');
  s.innerHTML = ouvert
    ? '<ellipse cx="15" cy="20" rx="13" ry="18" fill="#f4ead5" stroke="#8a6a3b" stroke-width="2"/><path d="M15 6 Q11 20 15 34 Q19 20 15 6" fill="#5b3a1a"/><path d="M12 12h-3M12 17h-4M12 22h-4M12 27h-3M18 12h3M18 17h4M18 22h4M18 27h3" stroke="#8a6a3b" stroke-width="1.2"/>'
    : '<ellipse cx="15" cy="20" rx="13" ry="18" fill="#d8b98a" stroke="#8a6a3b" stroke-width="2"/><ellipse cx="13" cy="15" rx="5" ry="7" fill="#f2dfbd" opacity="0.7"/>';
  s.setAttribute('aria-label', ouvert ? 'cauri ouvert' : 'cauri fermé');
  return s;
}

/** Bandeau des joueurs : pions à la maison, arrivés, captures. */
function dessinerBandeau(etat, g, moi, bandeau) {
  const cleBandeau = `${t.langue}|${moi}|${etat.tour}|${etat.phase}|${!!etat.regles.equipes}|${JSON.stringify(etat.joueurs.map((j) => [j.nom, j.pions, j.captures]))}`;
  if (bandeau.dataset.cle === cleBandeau) return; // rien n'a changé
  bandeau.dataset.cle = cleBandeau;
  bandeau.innerHTML = '';
  etat.joueurs.forEach((j, i) => {
    const arrives = j.pions.filter((p) => p === g.arrivee).length;
    const maison = j.pions.filter((p) => p === -1).length;
    bandeau.append(el('div', { class: `joueur${i === etat.tour && etat.phase !== 'fini' ? ' actif' : ''}` },
      el('span', { class: 'pastille', style: `background:${j.couleur}` }),
      el('div', { style: 'min-width:0' },
        el('div', { class: 'nom' }, nomAffiche(j.nom) + (i === moi ? t('toi') : '')),
        el('div', { class: 'stats' }, `🏠 ${maison} · 🎯 ${arrives}/${j.pions.length} · ⚔️ ${j.captures}`),
        partenaire(etat, i) !== null ? el('div', { class: 'stats' }, t('partenaireDe', { nom: nomAffiche(etat.joueurs[partenaire(etat, i)].nom) })) : '')));
  });
}

function dessinerJeu() {
  if (!session) return;
  const etat = session.etat;
  if (!etat) return;
  if ($('ecran-jeu').hidden) aller('jeu');
  const g = geometrie(etat.regles, etat.joueurs.length);
  const moi = session.mode === 'ligne' ? session.place : null;
  const actif = etat.joueurs[etat.tour];
  const peut = jePeuxJouer();
  const tousCoups = peut ? coupsPossibles(etat) : [];
  // Lancers cumulés : on joue une valeur à la fois (celle choisie, sinon la première utilisable)
  let coups = tousCoups;
  if (Array.isArray(etat.reserve) && tousCoups.length) {
    if (!tousCoups.some((c) => c.ival === session.ival)) session.ival = tousCoups[0].ival;
    coups = tousCoups.filter((c) => c.ival === session.ival);
  }
  dessinerReserve(etat, tousCoups);

  dessinerBandeau(etat, g, moi, $('jeu-joueurs'));
  dessinerPlateau(etat, g, coups);
  dessinerProbleme(etat, g);
  dessinerTutoriel();
  if (!animation || !$('des').classList.contains('roule')) dessinerDes(etat);

  // Partie guidée : le conseil du moment
  $('guide').hidden = !session.guide;
  if (session.guide) {
    const c = conseilGuide(etat);
    $('guide-texte').textContent = t(c.cle, c.params);
  }

  // Consigne
  let consigne;
  const nomActif = nomAffiche(actif.nom);
  if (etat.phase === 'fini') {
    const part = partenaire(etat, etat.gagnant);
    consigne = part !== null ? t('gagneEquipe', { a: nomAffiche(etat.joueurs[etat.gagnant].nom), b: nomAffiche(etat.joueurs[part].nom) })
      : t('gagne', { nom: nomAffiche(etat.joueurs[etat.gagnant].nom) });
  }
  else if (session.mode === 'ligne' && etat.tour !== moi) consigne = t('tourDe', { nom: nomActif });
  else if (animation) consigne = t('pionAvance');
  else if (session.mode === 'tuto' && session.statut !== 'en_cours') consigne = '';
  else if (actif.ordi) consigne = t('reflechit', { nom: nomActif });
  else if (session.mode === 'probleme') consigne = session.resultat ? '' : new Set(tousCoups.map((c) => c.valeur)).size > 1 ? t('choisisValeur') : t('touchePionBlanc');
  else if (etat.phase === 'lancer') consigne = session.mode === 'local' ? t('aToiLocal', { nom: nomActif }) : t('aToi');
  else if (new Set(tousCoups.map((c) => c.valeur)).size > 1) consigne = t('choisisValeur');
  else consigne = t('touchePionBlanc');
  $('jeu-consigne').textContent = consigne;
  $('jeu-consigne').style.color = etat.phase === 'fini' ? '' : actif.couleur;

  $('btn-lancer').disabled = !(peut && etat.phase === 'lancer');
  $('btn-lancer').classList.toggle('a-toi', peut && etat.phase === 'lancer');
  $('btn-lancer').hidden = etat.phase === 'fini' || session.mode === 'probleme';
  $('btn-rejouer').hidden = !(etat.phase === 'fini' && session.mode === 'local');
  if (etat.phase !== 'fini') $('gain-partie').hidden = true;
  $('btn-revoir').hidden = !(etat.phase === 'fini' && Array.isArray(etat.histo));
  $('btn-partager-partie').hidden = !(etat.phase === 'fini' && Array.isArray(etat.histo) && session.mode !== 'probleme');
  const enLigneFinie = etat.phase === 'fini' && session.mode === 'ligne' && !session.spectateur;
  $('btn-revanche').hidden = !enLigneFinie;
  $('btn-revanche').textContent = session.partie && session.partie.revanche ? t('rejoindreRevanche') : t('revanche');
  $('reactions').hidden = session.mode !== 'ligne' || !!session.spectateur;
  $('bandeau-spectateur').hidden = !session.spectateur;
  if (session.spectateur) $('btn-lancer').hidden = true;
  placerZonePartie();
  noterStats(etat);
  const entree = coups.find((c) => c.depuis === -1 && !c.groupe);
  $('btn-entrer').hidden = !entree;
  const groupe = coups.find((c) => c.groupe);
  $('btn-entrer-groupe').hidden = !groupe;
  if (groupe) $('btn-entrer-groupe').textContent = t('entrerGroupe', { n: groupe.groupe.length });

  // Journal et règles : reconstruits seulement s'ils ont changé (plus fluide)
  const journal = $('journal');
  const cleJournal = `${t.langue}|${etat.numero}|${etat.journal.length}|${etat.journal[etat.journal.length - 1]}`;
  if (journal.dataset.cle !== cleJournal) {
    journal.dataset.cle = cleJournal;
    journal.replaceChildren(...etat.journal.map((l) => el('li', {}, traduireJournal(l, t))));
  }
  const cleRegles = `${t.langue}|${JSON.stringify(etat.regles)}`;
  if ($('jeu-regles').dataset.cle !== cleRegles) {
    $('jeu-regles').dataset.cle = cleRegles;
    $('jeu-regles').replaceChildren(...resumeReglesTraduit(etat.regles, t).map((l) => el('li', {}, l)));
  }
  garderPartieLocale();
  faireJouerOrdi();
}

// ---------------------------------------------------------------- revanche et messages rapides
$('btn-revanche').addEventListener('click', async () => {
  if (!session || session.mode !== 'ligne') return;
  $('btn-revanche').disabled = true;
  try {
    const api = await obtenirEnLigne();
    const code = await api.revanche(session.partie.code, session.jeton);
    await ouvrirPartieEnLigne(code, session.place, session.jeton);
  } catch (e) {
    message('jeu-message', traduireErreur(e.message, t), true);
  } finally {
    $('btn-revanche').disabled = false;
  }
});

REACTIONS.forEach((texte) => {
  const b = el('button', { class: 'reaction', 'data-reaction': texte }, traduireReaction(texte, t));
  b.addEventListener('click', async () => {
    if (!session || session.mode !== 'ligne') return;
    try {
      await (await obtenirEnLigne()).reagir(session.partie.code, session.jeton, texte);
    } catch (e) {
      message('jeu-message', traduireErreur(e.message, t), true);
    }
  });
  $('reactions').append(b);
});

let minuteurBulle = null;
/** Affiche un message rapide reçu (ou envoyé) pendant 3 secondes. */
function montrerReaction(reaction) {
  const j = session && session.etat && session.etat.joueurs[reaction.place];
  const nom = nomAffiche(j ? j.nom : (session.partie.joueurs[reaction.place] || {}).nom || '?');
  const bulle = $('bulle-reaction');
  bulle.textContent = `${nom}${reaction.place === session.place ? t('toi') : ''} : ${traduireReaction(reaction.texte, t)}`;
  bulle.style.borderColor = COULEURS[reaction.place] ? COULEURS[reaction.place].code : '';
  bulle.hidden = false;
  clearTimeout(minuteurBulle);
  minuteurBulle = setTimeout(() => { bulle.hidden = true; }, 3000);
}

function svg(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
}

/** Dessine le plateau dans `plateau` (svg). avecTrajet : dessiner le trajet d'un joueur (aide). */
function dessinerPlateau(etat, g, coups, plateau = $('plateau'), avecTrajet = voirTrajet) {
  const n = g.n;
  const S = 100;
  const racine = plateau;
  const zone = zoneCase(g, S);
  const T = themePlateau(themeChoisi());
  const id = (nom) => `${racine.id}-${nom}`; // identifiants propres à ce dessin (plusieurs plateaux dans la page)
  // En ligne, chaque joueur voit son bras en bas, face à lui : on tourne tout le plateau
  const angle = racine.id === 'plateau' && session && session.mode === 'ligne' && !session.spectateur ? angleVue(g, session.place)
    : racine.id === 'plateau' && session && session.mode === 'probleme' ? angleVue(g, session.liste[session.index].joueur) : 0;
  // Trajet d'aide : en ligne, son propre trajet ; en local, celui du joueur humain qui joue (ou du premier humain)
  const premierHumain = Math.max(0, etat.joueurs.findIndex((j) => !j.ordi));
  const qui = !(avecTrajet && session) ? null
    : session.mode === 'ligne' ? (session.spectateur ? etat.tour : session.place) : (etat.joueurs[etat.tour].ordi ? premierHumain : etat.tour);

  const avecLueur = {};
  // Pour la fluidité : le décor (fond, cases, arcs, trajet) n'est dessiné qu'une fois ;
  // ensuite, seuls les pions et les repères sont redessinés.
  const cleDecor = JSON.stringify([themeChoisi(), g.forme, n, angle, etat.joueurs.map((j) => j.couleur), qui]);
  if (racine._cleDecor === cleDecor && racine._mobile) {
    racine._mobile.innerHTML = '';
    plateau = racine._mobile;
    dessinerPionsEtRepères();
    return;
  }
  racine.innerHTML = '';
  racine.setAttribute('viewBox', `0 0 ${n * S} ${n * S}`);
  const tourne = svg('g', angle ? { transform: `rotate(${angle} ${(n * S) / 2} ${(n * S) / 2})` } : {}, racine);
  plateau = svg('g', {}, tourne);

  // Dégradés du thème
  const defs = svg('defs', {}, plateau);
  if (T.fondLueur) {
    const rg = svg('radialGradient', { id: id('fond-lueur'), cx: '50%', cy: '50%', r: '60%' }, defs);
    svg('stop', { offset: '0%', 'stop-color': T.fondLueur }, rg);
    svg('stop', { offset: '100%', 'stop-color': T.fond }, rg);
    const lg = svg('linearGradient', { id: id('verre'), x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    svg('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0.10 }, lg);
    svg('stop', { offset: '55%', 'stop-color': '#ffffff', 'stop-opacity': 0 }, lg);
  }
  // (Plus de filtre de flou : il rendait le jeu lent sur téléphone. La lueur vient de traits doublés.)

  // Couleur de chaque joueur : sa case de départ, sa colonne d'arrivée (croix) et ses croix
  const teintes = new Map();
  etat.joueurs.forEach((j, i) => {
    const ch = g.chemins[i];
    teintes.set(cle(ch[0]), j.couleur);
    if (g.forme === 'croix') ch.slice(0, g.debutBoucle + 1).forEach((p) => teintes.set(cle(p), j.couleur));
  });

  if (g.forme === 'croix') {
    svg('rect', { x: 0, y: 0, width: n * S, height: n * S, rx: 24, fill: T.fondLueur ? `url(#${id('fond-lueur')})` : T.fond }, plateau);
    if (T.lueur) {
      // Grille d'hologramme très fine, plus visible au centre
      const motif = svg('pattern', { id: id('holo'), width: S / 4, height: S / 4, patternUnits: 'userSpaceOnUse' }, defs);
      svg('path', { d: `M${S / 4} 0V${S / 4}M0 ${S / 4}H${S / 4}`, stroke: T.diagonaleLueur, 'stroke-width': 0.6, opacity: 0.35, fill: 'none' }, motif);
      svg('rect', { x: 0, y: 0, width: n * S, height: n * S, rx: 24, fill: `url(#${id('holo')})`, opacity: 0.6 }, plateau);
    }
    // Diagonales : des coins du plateau jusqu'au centre, à travers les cases de coin
    const { r: r0, c: c0, taille: t } = g.centre;
    const coins = [[0, 0, c0, r0], [n, 0, c0 + t, r0], [0, n, c0, r0 + t], [n, n, c0 + t, r0 + t]];
    coins.forEach(([x1, y1, x2, y2]) => {
      svg('line', { x1: x1 * S, y1: y1 * S, x2: x2 * S, y2: y2 * S, stroke: T.diagonale, 'stroke-width': 10, 'stroke-linecap': 'round' }, plateau);
      svg('line', { x1: x1 * S, y1: y1 * S, x2: x2 * S, y2: y2 * S, stroke: T.diagonaleLueur, 'stroke-width': 3, opacity: 0.7, ...avecLueur }, plateau);
    });
    // 3 arcs à chaque coin du centre : passage d'un bras au suivant
    arcsCroix(g, S).forEach((d) => {
      svg('path', { d, fill: 'none', stroke: T.arc, 'stroke-width': 7, 'stroke-linecap': 'round' }, plateau);
      if (T.lueur) svg('path', { d, fill: 'none', stroke: T.arcLueur, 'stroke-width': 7, opacity: 0.18 }, plateau);
      svg('path', { d, fill: 'none', stroke: T.arcLueur, 'stroke-width': 2.5, opacity: 0.85, ...avecLueur }, plateau);
    });
    // Écriture tamoule dans les coins du haut, comme sur les plateaux du commerce
    [['தாயம்', 2.4], ['விளையாட்டு', n - 2.4]].forEach(([texte, cx]) => {
      const t = svg('text', { x: cx * S, y: 0.62 * S, 'text-anchor': 'middle', 'font-size': 0.48 * S, 'font-weight': 700,
        fill: T.ecriture, opacity: 0.9, 'font-family': "'Noto Sans Tamil', 'Latha', sans-serif", ...avecLueur }, racine); // écriture jamais à l'envers
      t.textContent = texte;
    });
  }
  g.cases.forEach((k) => {
    const [r, c] = k.split(',').map(Number);
    if (g.forme === 'carre' && r === g.centre.r && c === g.centre.c) return;
    const x = c * S, y = r * S;
    const teinte = teintes.get(k);
    svg('rect', { x: x + 2, y: y + 2, width: S - 4, height: S - 4, rx: 6, fill: T.caseFond, stroke: T.caseTrait, 'stroke-width': 3 }, plateau);
    if (teinte) svg('rect', { x: x + 2, y: y + 2, width: S - 4, height: S - 4, rx: 6, fill: teinte, 'fill-opacity': T.teinteOpacite }, plateau);
    if (T.fondLueur) svg('rect', { x: x + 4, y: y + 4, width: S - 8, height: S - 8, rx: 5, fill: `url(#${id('verre')})` }, plateau);
    if (g.refuges.has(k)) {
      svg('path', { d: `M${x + 14} ${y + 14}L${x + S - 14} ${y + S - 14}M${x + S - 14} ${y + 14}L${x + 14} ${y + S - 14}`,
        stroke: teinte || T.croixRefuge, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: teinte ? 0.95 : 0.6 }, plateau);
    }
  });

  // Centre (pazham)
  const ct = zone(cle([g.chemins[0][g.arrivee][0], g.chemins[0][g.arrivee][1]]));
  svg('rect', { x: ct.x + 2, y: ct.y + 2, width: ct.w - 4, height: ct.w - 4, rx: 8, fill: g.forme === 'croix' ? T.centreFond : '#c98b3c',
    stroke: T.centreTrait, 'stroke-width': 3, ...(g.forme === 'croix' ? avecLueur : {}) }, plateau);
  svg('path', { d: g.forme === 'croix'
    ? `M${ct.x + 6} ${ct.y + 6}L${ct.x + ct.w - 6} ${ct.y + ct.w - 6}M${ct.x + ct.w - 6} ${ct.y + 6}L${ct.x + 6} ${ct.y + ct.w - 6}`
    : `M${ct.x + 50} ${ct.y + 14}L${ct.x + 86} ${ct.y + 50}L${ct.x + 50} ${ct.y + 86}L${ct.x + 14} ${ct.y + 50}Z`,
  fill: 'none', stroke: g.forme === 'croix' ? T.centreCroix : '#fff3da', 'stroke-width': g.forme === 'croix' ? 3 : 4, opacity: 0.8 }, plateau);

  // Trajet d'un joueur (aide) : ligne pointillée avec des flèches
  if (qui !== null) {
    const centre = (p) => { const z = zone(cle(p)); return `${z.x + z.w / 2},${z.y + z.w / 2}`; };
    const ch = g.chemins[qui];
    const couleur = etat.joueurs[qui].couleur;
    const marqueur = svg('marker', { id: id('fleche'), viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto' }, defs);
    svg('path', { d: 'M0 0L10 5L0 10Z', fill: couleur }, marqueur);
    svg('polyline', { points: ch.map(centre).join(' '), fill: 'none', stroke: couleur, 'stroke-width': 8,
      'stroke-dasharray': '4 14', 'stroke-linecap': 'round', opacity: 0.85 }, plateau);
    for (let i = 2; i < ch.length; i += 3) {
      svg('line', { x1: centre(ch[i - 1]).split(',')[0], y1: centre(ch[i - 1]).split(',')[1], x2: centre(ch[i]).split(',')[0],
        y2: centre(ch[i]).split(',')[1], stroke: couleur, 'stroke-width': 8, 'marker-end': `url(#${id('fleche')})`, opacity: 0.9 }, plateau);
    }
  }

  // Couche mobile (pions, dernier coup, destinations, éclat) : redessinée à chaque fois
  racine._cleDecor = cleDecor;
  racine._mobile = svg('g', {}, tourne);
  racine._glisse = svg('g', {}, tourne); // repère tourné comme le plateau (pour placer le pion qui glisse)
  plateau = racine._mobile;
  dessinerPionsEtRepères();

  function dessinerPionsEtRepères() {
  // Dernier coup joué
  if (etat.dernierCoup) {
    const z = zone(cle(g.chemins[etat.dernierCoup.joueur][etat.dernierCoup.vers]));
    svg('rect', { x: z.x + 6, y: z.y + 6, width: z.w - 12, height: z.w - 12, rx: 8, fill: 'none',
      stroke: T.dernierCoup || etat.joueurs[etat.dernierCoup.joueur].couleur, 'stroke-width': 5, opacity: 0.8, ...avecLueur }, plateau);
  }

  // Destinations possibles
  coups.forEach((cp) => {
    const z = zone(cle(g.chemins[etat.tour][cp.vers]));
    svg('circle', { cx: z.x + z.w / 2, cy: z.y + z.w / 2, r: z.w / 2 - 10, fill: 'none', stroke: etat.joueurs[etat.tour].couleur,
      'stroke-width': 5, 'stroke-dasharray': '10 8' }, plateau);
  });

  // Pions (les miens portent le style choisi dans « Ma progression »)
  const mesPions = joueursDeCetAppareil(etat);
  const monStyle = mesPions.size ? styleValide(stylePion, lireProgression()) : 'spClassique';
  const jouables = new Set(coups.filter((c) => c.depuis >= 0).map((c) => `${etat.tour}:${c.pion}`));
  // Plateau en croix : pions à la maison et pions arrivés dessinés dans le centre
  const auCentre = pionsAuCentre(g, etat, S);
  const cleCentre = cle(g.chemins[0][g.arrivee]);
  const entree = coups.find((c) => c.depuis === -1 && !c.groupe);
  auCentre.forEach((p) => {
    const j = etat.joueurs[p.joueur];
    const jouable = !p.arrive && !!entree && p.joueur === etat.tour;
    const grp = svg('g', { class: jouable ? 'pion-jouable' : '' }, plateau);
    if (jouable) svg('circle', { cx: p.cx, cy: p.cy, r: p.r + 12, fill: T.jouable, opacity: 0.28 }, grp);
    if (p.arrive) svg('circle', { cx: p.cx, cy: p.cy, r: p.r + 6, fill: T.arrive, stroke: T.arriveTrait, 'stroke-width': 2, ...avecLueur }, grp);
    svg('circle', { cx: p.cx, cy: p.cy, r: p.r, fill: j.couleur, stroke: jouable ? T.jouable : T.pionTrait, 'stroke-width': jouable ? 5 : 2.5, ...avecLueur }, grp);
    if (racine.id === 'plateau' && mesPions.has(p.joueur)) decorer(grp, p.cx, p.cy, p.r, monStyle);
    svg('circle', { cx: p.cx - p.r * 0.3, cy: p.cy - p.r * 0.3, r: p.r * 0.3, fill: T.pionReflet, opacity: 0.35 }, grp);
    if (jouable) {
      const cible = svg('circle', { cx: p.cx, cy: p.cy, r: Math.max(p.r, 40), fill: 'transparent' }, grp);
      cible.style.cursor = 'pointer';
      grp.addEventListener('click', () => { if (jePeuxJouer()) appliquer(jouer(session.etat, entree.pion, false, entree.ival)); });
    }
  });
  pionsParCase(etat).forEach((liste, k) => {
    if (auCentre.length && k === cleCentre) return;
    const z = zone(k);
    const cote = Math.ceil(Math.sqrt(liste.length));
    const pas = (z.w - 16) / cote;
    const rayon = Math.min(38, pas * 0.45);
    liste.forEach((p, i) => {
      const cx = z.x + 8 + pas * (i % cote) + pas / 2;
      const cy = z.y + 8 + pas * Math.floor(i / cote) + pas / 2;
      if (racine.id === 'plateau' && session && session.masques && session.masques.has(`${p.joueur}:${p.pion}`)) return;
      const j = etat.joueurs[p.joueur];
      const jouable = jouables.has(`${p.joueur}:${p.pion}`);
      const bouge = racine.id === 'plateau' && session && session.enMouvement &&
        session.enMouvement.joueur === p.joueur && session.enMouvement.pion === p.pion;
      const grp = svg('g', { class: jouable ? 'pion-jouable' : bouge ? 'pion-bouge' : '' }, plateau);
      if (jouable) svg('circle', { cx, cy, r: rayon + 12, fill: T.jouable, opacity: 0.28 }, grp);
      svg('circle', { cx, cy, r: rayon, fill: j.couleur, stroke: jouable ? T.jouable : T.pionTrait, 'stroke-width': jouable ? 6 : 3, ...avecLueur }, grp);
      if (racine.id === 'plateau' && mesPions.has(p.joueur)) decorer(grp, cx, cy, rayon, monStyle);
      svg('circle', { cx: cx - rayon * 0.3, cy: cy - rayon * 0.3, r: rayon * 0.3, fill: T.pionReflet, opacity: 0.35 }, grp);
      if (jouable) {
        // zone de toucher plus large que le pion
        const cible = svg('circle', { cx, cy, r: Math.max(rayon, 60), fill: 'transparent' }, grp);
        cible.style.cursor = 'pointer';
        grp.addEventListener('click', () => {
          const c = coups.find((x) => x.pion === p.pion && !x.groupe);
          if (jePeuxJouer() && c) appliquer(jouer(session.etat, p.pion, false, c.ival));
        });
      }
    });
  });

  // Éclat (pion mangé, pion arrivé)
  if (racine.id === 'plateau' && session && session.eclat) {
    const z = zone(session.eclat.k);
    svg('circle', { cx: z.x + z.w / 2, cy: z.y + z.w / 2, r: z.w / 2, fill: 'none', stroke: session.eclat.couleur,
      'stroke-width': 10, class: 'eclat' }, plateau);
  }
  }
}

// ---------------------------------------------------------------- revoir une partie
let revoir = null; // { etats, i, retour, minuteur }

/** Lignes du journal ajoutées entre deux états (le journal garde seulement les 30 dernières). */
function lignesAjoutees(avant, apres) {
  const a = avant.journal, b = apres.journal;
  for (let n = 1; n <= 4; n++) {
    const debutB = b.slice(0, b.length - n);
    const finA = a.slice(a.length - debutB.length);
    if (debutB.length === finA.length && debutB.every((l, i) => l === finA[i])) return b.slice(b.length - n);
  }
  return b.slice(-1);
}

function ouvrirRevoir(etatFinal, retour) {
  const etats = revoirPartie(etatFinal);
  if (!etats) {
    message(retour === 'jeu' ? 'jeu-message' : 'message-accueil', t('pasDeReplay'), true);
    return;
  }
  arreterLecture();
  revoir = { etats, i: 0, retour, minuteur: null, analyses: null };
  $('revoir-analyser').hidden = false;
  $('revoir-analyser').disabled = false;
  $('revoir-analyser').textContent = t('anAnalyser');
  $('revoir-resume').hidden = true;
  $('revoir-curseur').max = etats.length - 1;
  aller('revoir');
  dessinerRevoir();
}

function dessinerRevoir() {
  if (!revoir) return;
  const e = revoir.etats[revoir.i];
  const g = geometrie(e.regles, e.joueurs.length);
  dessinerBandeau(e, g, null, $('revoir-joueurs'));
  dessinerPlateau(e, g, [], $('plateau-revoir'), false);
  dessinerDes(e, $('des-revoir'));
  $('revoir-ligne').textContent = revoir.i === 0 ? t('debutPartieReplay')
    : lignesAjoutees(revoir.etats[revoir.i - 1], e).map((l) => traduireJournal(l, t)).join(' ');
  $('revoir-ligne').style.color = revoir.i === 0 ? '' : e.joueurs[(e.dernierLancer || { joueur: 0 }).joueur].couleur;
  $('revoir-etape').textContent = t('etapeN', { n: revoir.i, total: revoir.etats.length - 1 });
  $('revoir-curseur').value = String(revoir.i);
  const fin = revoir.i >= revoir.etats.length - 1;
  $('revoir-debut').disabled = $('revoir-prec').disabled = revoir.i === 0;
  $('revoir-suiv').disabled = $('revoir-fin').disabled = fin;
  $('revoir-lecture').textContent = revoir.minuteur ? t('rPause') : t('rLecture');
  dessinerAnalyse(e, g);
}

// ---------------------------------------------------------------- analyse de la partie (avec voix)
const VOIX_LANGUES = { fr: 'fr-FR', en: 'en-GB', ta: 'ta-IN', hi: 'hi-IN', si: 'si-LK' };
let voixActive = (() => { try { return localStorage.getItem('thaayam:voix') !== 'non'; } catch { return true; } })();
function parler(texte) {
  if (!voixActive || !texte || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte.replace(/[🧠⏭!]/gu, ''));
    u.lang = VOIX_LANGUES[t.langue] || 'fr-FR';
    const voix = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (voix) u.voice = voix;
    u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch { /* pas de voix sur cet appareil */ }
}
function majBoutonVoix() {
  $('revoir-voix').textContent = voixActive ? t('anVoixOui') : t('anVoixNon');
  $('revoir-voix').hidden = !revoir || !revoir.analyses || !('speechSynthesis' in window);
}
$('revoir-voix').addEventListener('click', () => {
  voixActive = !voixActive;
  try { localStorage.setItem('thaayam:voix', voixActive ? 'oui' : 'non'); } catch { /* ignoré */ }
  if (!voixActive && 'speechSynthesis' in window) speechSynthesis.cancel();
  majBoutonVoix();
});

/** Texte du commentaire d'un coup analysé. */
function texteAnalyse(a, e) {
  const nom = nomAffiche(e.joueurs[a.joueur].nom);
  let txt = t(a.cle, { nom });
  if (a.motif) txt += ` ${t(a.motif, { v: a.valeur })}`;
  return txt;
}

function dessinerAnalyse(e, g) {
  const zone = $('revoir-analyse');
  const a = revoir.analyses && revoir.analyses[revoir.i];
  majBoutonVoix();
  $('revoir-erreur').hidden = !revoir.analyses;
  zone.hidden = !a;
  if (!a) return;
  zone.textContent = texteAnalyse(a, e);
  zone.className = `analyse-coup ${a.cle}`;
  // Le meilleur coup en vert sur le plateau (pion de départ et case d'arrivée)
  if (a.motif && a.meilleur) {
    const S = 100;
    const z = zoneCase(g, S);
    const couche = $('plateau-revoir')._mobile || $('plateau-revoir');
    const chemin = g.chemins[a.joueur];
    const cercle = (pos, plein) => {
      if (pos < 0) return;
      const c = z(cle(chemin[pos]));
      svg('circle', { cx: c.x + c.w / 2, cy: c.y + c.w / 2, r: c.w / 2 - 8, fill: plein ? 'rgba(46,204,113,0.18)' : 'none',
        stroke: '#2ecc71', 'stroke-width': 7, 'stroke-dasharray': plein ? '' : '10 8' }, couche);
    };
    cercle(a.meilleur.depuis, true);
    cercle(a.meilleur.vers, false);
  }
  if (revoir.parle !== revoir.i) { revoir.parle = revoir.i; parler(zone.textContent); }
}

$('revoir-analyser').addEventListener('click', async () => {
  if (!revoir || revoir.analyses || revoir.enAnalyse) return;
  arreterLecture();
  const r = revoir;
  r.enAnalyse = true;
  const b = $('revoir-analyser');
  b.disabled = true;
  const humains = new Set(r.etats[0].joueurs.map((j, i) => (j.ordi ? -1 : i)).filter((i) => i >= 0));
  const analyses = new Array(r.etats.length).fill(null);
  for (let i = 1; i < r.etats.length; i++) {
    const avant = r.etats[i - 1];
    if (humains.has(avant.tour)) {
      try { analyses[i] = analyserCoup(avant, r.etats[i]); } catch { analyses[i] = null; }
    }
    if (i % 4 === 0) {
      b.textContent = t('anEnCours', { p: Math.round((100 * i) / r.etats.length) });
      await pause(0); // laisse l'écran respirer
      if (revoir !== r) return; // l'écran a été quitté
    }
  }
  r.analyses = analyses;
  r.enAnalyse = false;
  b.hidden = true;
  b.disabled = false;
  b.textContent = t('anAnalyser');
  const e0 = r.etats[0];
  const lignes = resumerAnalyse(analyses, e0.joueurs.length).filter((x) => x.coups > 0)
    .map((x) => t('anResume', { nom: nomAffiche(e0.joueurs[x.joueur].nom), p: x.precision, m: x.meilleurs, i: x.imprecisions, e: x.erreurs, g: x.gaffes }));
  $('revoir-resume').replaceChildren(...lignes.map((l) => el('li', {}, l)));
  $('revoir-resume').hidden = !lignes.length;
  // Progression : défi « Analyse une partie », trophée de précision (un seul joueur humain analysé)
  const jugés = resumerAnalyse(analyses, e0.joueurs.length).filter((x) => x.coups > 0);
  const a = noterAnalyse(lireProgression(), jugés.length === 1 ? jugés[0].precision : null);
  memoire.ecrire('thaayam:progression', JSON.stringify(a.progression));
  const bravo = [...a.gain.defis.map((d) => t('gainDefi', { nom: t(d) })), ...a.gain.trophees.map((x) => t('gainTrophee', { nom: t(x) }))];
  if (bravo.length) lignes.push(...bravo);
  if (bravo.length) $('revoir-resume').append(...bravo.map((l) => el('li', {}, l)));
  parler(lignes.join(' '));
  r.parle = r.i;
  dessinerRevoir();
});

$('revoir-erreur').addEventListener('click', () => {
  if (!revoir || !revoir.analyses) return;
  arreterLecture();
  const mauvais = (a) => a && (a.cle === 'anErreur' || a.cle === 'anGaffe' || a.cle === 'anImprecision');
  let j = revoir.analyses.findIndex((a, k) => k > revoir.i && mauvais(a));
  if (j < 0) j = revoir.analyses.findIndex(mauvais);
  if (j < 0) { $('revoir-analyse').hidden = false; $('revoir-analyse').textContent = t('anAucuneErreur'); parler(t('anAucuneErreur')); return; }
  allerEtape(j);
});

function allerEtape(i) {
  if (!revoir) return;
  revoir.i = Math.max(0, Math.min(revoir.etats.length - 1, i));
  if (revoir.i >= revoir.etats.length - 1) arreterLecture();
  dessinerRevoir();
}
function arreterLecture() {
  if (revoir && revoir.minuteur) clearInterval(revoir.minuteur);
  if (revoir) revoir.minuteur = null;
}
$('revoir-debut').addEventListener('click', () => { arreterLecture(); allerEtape(0); });
$('revoir-prec').addEventListener('click', () => { arreterLecture(); allerEtape(revoir.i - 1); });
$('revoir-suiv').addEventListener('click', () => { arreterLecture(); allerEtape(revoir.i + 1); });
$('revoir-fin').addEventListener('click', () => { arreterLecture(); allerEtape(Infinity); });
$('revoir-curseur').addEventListener('input', (e) => { arreterLecture(); allerEtape(Number(e.target.value)); });
$('revoir-lecture').addEventListener('click', () => {
  if (!revoir) return;
  if (revoir.minuteur) { arreterLecture(); dessinerRevoir(); return; }
  if (revoir.i >= revoir.etats.length - 1) revoir.i = 0;
  revoir.minuteur = setInterval(() => allerEtape(revoir.i + 1), 900);
  dessinerRevoir();
});
$('btn-revoir-retour').addEventListener('click', () => {
  arreterLecture();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const retour = revoir ? revoir.retour : 'accueil';
  revoir = null;
  if (retour === 'jeu' && session && session.etat) { aller('jeu'); dessinerJeu(); }
  else { aller('accueil'); afficherAccueil(); }
});

// ---------------------------------------------------------------- démarrage
async function demarrage() {
  afficherAccueil();
  const partage = new URLSearchParams(location.search).get('revoir');
  if (partage) {
    try {
      const etat = await (await obtenirEnLigne()).lirePartage(partage);
      ouvrirRevoir(etat, 'accueil');
    } catch (e) { message('message-accueil', traduireErreur(e.message, t), true); }
    history.replaceState(null, '', location.pathname);
    return;
  }
  const regarder = new URLSearchParams(location.search).get('regarder');
  if (regarder) {
    try { await ouvrirSpectateur(regarder.toUpperCase()); } catch (e) { message('message-accueil', traduireErreur(e.message, t), true); }
    return;
  }
  const code = new URLSearchParams(location.search).get('code');
  if (!code) return;
  const place = (() => { try { return JSON.parse(memoire.lire(`thaayam:${code.toUpperCase()}`)); } catch { return null; } })();
  if (!place) return;
  try {
    await ouvrirPartieEnLigne(code.toUpperCase(), place.place, place.jeton);
  } catch (e) {
    message('message-accueil', traduireErreur(e.message, t), true);
  }
}
appliquerLangue();
demarrage();
