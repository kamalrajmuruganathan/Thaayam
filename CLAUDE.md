# CLAUDE.md — Thaayam

## Le projet
- Jeu de plateau tamoul Thaayam, en ligne entre amis + local. Propriétaire : Kamal (pas développeur de métier :
  explications simples, étapes numérotées, **en français correct**).
- `moteur/` = source unique des règles (ES modules purs, sans API navigateur). Utilisé par `web/` (copié dans
  `web/moteur/` par `npm run web` et par le build Cloudflare (`wrangler.jsonc`) — ce dossier copié est ignoré par git) et par `app/`
  (Metro surveille `../moteur` via `metro.config.js`).
- En ligne : Supabase (même projet que Kamal Campus), tables `thaayam_parties` / `thaayam_jetons`, RPC
  `thaayam_creer`, `thaayam_rejoindre`, `thaayam_demarrer`, `thaayam_jouer`, `thaayam_revanche`, `thaayam_reagir`,
  `thaayam_menage` (`supabase/thaayam.sql`). Statistiques locales : `moteur/stats.js`.
  L'état complet du jeu (JSON) est stocké dans `thaayam_parties.etat` ; `version` évite les coups en double.

- Langues : `moteur/i18n.js` (`traducteur(langue)` → `t(cle, params)`, 5 langues, test « toutes les clés ») ; le moteur
  et le serveur écrivent en français, retraduits à l'affichage (`traduireJournal`, `traduireErreur`, `traduireNom`…) ;
  page des règles : `moteur/textes-regles.js`. Tout nouveau texte affiché doit passer par une clé, dans les 5 langues.
- Thèmes : `moteur/themes.js` (couleurs du plateau ; `THEMES` = cristal par défaut, temple, nuit, bois ; `themeValide`) ;
  site : `data-skin` sur `<html>` + règles CSS `:root[data-skin="…"]` dans `web/style.css` ; appli : `ThemeContexte`,
  palettes et `couleursDes` dans `app/src/ui.js`, ambiance futuriste `app/src/Ambiance.js`.
- Textes des nouveautés : `moteur/i18n-plus.js` (une ligne = les 5 langues côte à côte), fusionnés dans `i18n.js`.
- Revoir une partie : `etat.histo` (« d1.0 », « c1010 », « p2 », « g2 », « p2:1 » = valeur n° 1 de la réserve) + `revoirPartie()` (`moteur/partie.js`).
- Analyse de partie (site et appli, écran « Revoir ») : `moteur/analyse.js` (`analyserCoup` compare chaque coup humain au meilleur
  coup noté par `noterCoups` de `ia.js`, seuils `SEUILS`, motifs couper / sortir / arriver / danger ; `resumerAnalyse`),
  meilleur coup en vert sur le plateau, voix avec `speechSynthesis` sur le site (bouton 🔊, `thaayam:voix`) et `expo-speech` dans l'appli (`app/src/ecrans/Revoir.js`, prop `conseil` de `Plateau`).
- Problèmes du jour : `moteur/problemes.js` (`problemesDuJour(jour)` : 3 positions tirées de parties d'ordinateurs rejouées
  avec `rngGraine(date#k)`, coup nettement meilleur d'au moins `ECART_MIN` ; `verifierProbleme` via `analyserCoup`),
  `noterProbleme` dans progression.js (1er essai seulement, +30 XP, série de jours). Site : `session.mode === 'probleme'`
  (écran de jeu réutilisé, encadré `#probleme`) ; appli : `app/src/ecrans/Problemes.js` (Jeu avec `enTete`, `suggestion`, `bloque`).
- Partie du jour : `moteur/jour.js` (contre l'ordinateur normal ; n-ième lancer de chaque joueur = graine « jour|place|n »,
  coups de l'ordinateur à graine fixe ; `etat.partieDuJour`, `etat.lancersJour`, `etat.entrainement` dès le 2e essai du jour ;
  stockage `thaayam:jour`) ; table `thaayam_jour` + RPC `thaayam_noter_jour` / `thaayam_jour_classement` (moi + amis).
- Styles de pions : `moteur/styles.js` (`STYLES_PIONS` débloqués par niveau ou trophées, `styleValide`, `decorPion` = formes
  dessinées sur les pions de cet appareil) ; site : `stylePion` (`thaayam:stylePion`), grille `#prog-styles` ; appli :
  `StylePionContexte` (`app/src/stylePion.js`) lu par `Plateau`, choix dans `Progression.js`.
- Équipes 2 contre 2 (`regles.equipes`, seulement à 4 joueurs) : `partenaire`, `allies`, `aGagne` (partie.js) ; pas de capture
  ni de blocage entre partenaires ; un joueur qui a fini est sauté ; l'équipe gagne quand les deux ont fini (`gagnant` = le
  dernier) ; IA alliée (ia.js) ; stats/progression via `aGagne` ; SQL : résultat du partenaire et cote d'équipe (`thaayam_coter`).
- Tournoi entre amis (4 ou 8 joueurs, élimination directe, tirage au sort au lancement) : tables `thaayam_tournois`,
  `thaayam_tournoi_joueurs`, `thaayam_tournoi_matchs`, RPC `thaayam_tournoi_creer/rejoindre/demarrer/lier/etat`,
  `thaayam_mes_tournois` ; `thaayam_jouer` appelle `thaayam_tournoi_fin` (vainqueur qualifié pour le tour suivant) ;
  `tournoiJouerMatch` (en-ligne.js) crée la partie du match ou rejoint celle de l'adversaire. Site : carte
  `carte-tournoi` + `ecran-tournoi` ; appli : `app/src/ecrans/Tournoi.js` (`CarteTournoi`).
- Mode histoire : `moteur/campagne.js` (`CHAPITRES` : 12 adversaires de facile à expert, noms et styles, nombre de pions ;
  `nouvellePartieCampagne`, `etoilesPartie` (victoire, ≥ 2 pions coupés, aucun pion adverse arrivé), `noterCampagne`,
  `estDebloque`, `etatCampagne`) ; `etat.campagne` ; stockage `thaayam:campagne`. Textes `<cle>Nom` / `<cle>Intro`.
  Site : carte `carte-campagne` + `ecran-campagne` ; appli : `app/src/ecrans/Campagne.js`.
- Regarder et partager : `thaayam_social` renvoie `en_direct` (parties en cours de mes amis, < 6 h, où je ne joue pas) ;
  spectateur = session `mode: 'ligne'`, `spectateur: true`, `place: -1` (pas de stats, discussion, appel, réactions ni revanche ;
  site `ouvrirSpectateur`, lien `?regarder=CODE`, bouton 👀 à côté de « Rejoindre » ; appli : `ouvrirEnLigne(code, -1, null, true)`,
  `Jeu` avec `moi = -1`). Partage d'une partie terminée : table `thaayam_partages` + RPC `thaayam_partager` (30 par jour,
  300 Ko max, gardé 180 jours) / `thaayam_partage` ; lien `?revoir=CODE` ouvre l'écran Revoir (avec l'analyse).
- Tutoriel pour débutants : `moteur/tutoriel.js` (7 leçons `LECONS` : dés, Kaapal, sortir, relancer, couper, passage bloqué,
  arriver ; positions préparées, dés imposés `lancerTutoriel`, `etatLecon` = reussi / rate / en_cours ; textes `<cle>Titre/Texte/But/Fin`),
  stockage `thaayam:tutoriel` ({ faites }). Site : carte `#carte-tutoriel` + encadré `#tutoriel` (session `mode: 'tuto'`) ;
  appli : `app/src/ecrans/Tutoriel.js` (`CarteTutoriel`, Jeu avec `lancerImpose`).
- Saisons et classement mondial : une saison = un mois UTC (« AAAA-MM »), `moteur/saisons.js` (`saisonDe`, `saisonVoisine`,
  `joursRestants`, `badgeSaison` 1er/2e/3e/top 10, `normaliserSaison`, `SAISON_DEBUT` = 2026-12). SQL : table `thaayam_saisons`,
  `thaayam_saison_ajouter` (interne ; 10 parties en ligne comptées par jour), `thaayam_saison_partie` (appelée par `thaayam_jouer` :
  gagnée +3, perdue +1, au moins 2 profils), `thaayam_noter_jour` (+5 / +1 au 1er essai), RPC `thaayam_saison` (50 premiers, ma place,
  mes badges des saisons passées) ; appliqué sur Supabase le 18/12/2026. `saison(cle, pseudo)` (en-ligne.js) crée le profil avec le
  pseudo, sauf données supprimées. Site : carte `#carte-saison` + `ecran-saison` ; appli : `app/src/ecrans/Saisons.js` (`CarteSaison`).
  Pseudos visibles de tous (indiqué dans `confidentialite.html`).
- Partie guidée : `moteur/guide.js` (`conseilGuide`, `lancerGuide`). Classement : `moteur/classement.js`
  (tri par cote en ligne si le serveur la donne, puis victoires).
- Progression (toutes les parties, sur l'appareil) : `moteur/progression.js` (`noterPartie`, `noterAnalyse`, XP et niveaux
  `niveauDe`, cote Elo `variationCote` contre l'ordinateur à cote fixe `COTE_ORDI`, rangs `RANGS` Bronze → Maître,
  `TROPHEES` (15), 3 défis par semaine `defisDeLaSemaine` (les mêmes pour tous, +100 XP), historique pour la courbe),
  stockage `thaayam:progression`. Site : carte d'accueil + écran `ecran-progression` + bandeau `#gain-partie` ; appli :
  `app/src/ecrans/Progression.js` (`ResumeProgression`, `GainPartie`). Cote en ligne (classement entre amis) :
  colonnes `cote` / `parties_cote` de `thaayam_joueurs`, calculée par `thaayam_coter` à la fin de `thaayam_jouer`
  (appliqué sur Supabase le 04/11/2026).
- Amis / classement / notifications : RPC `thaayam_profil`, `thaayam_lier`, `thaayam_ajouter_ami`, `thaayam_retirer_ami`,
  `thaayam_inviter`, `thaayam_social`, `thaayam_abonner`, `thaayam_cle_notifs` ; déclencheurs `thaayam_tour` et
  `thaayam_invitation` → `pg_net` → fonction Edge `supabase/functions/thaayam-notifier` (Web Push + Expo).
  Profil de l'appareil : `thaayam:profil` ({ id, secret, code_ami }) dans le stockage local.
- Discussion : table `thaayam_messages` + RPC `thaayam_ecrire` (1 message/s, 300 caractères, 200 derniers gardés),
  `messages` / `ecrire` / `suivreMessages` dans `moteur/en-ligne.js` ; site : `#zone-partie-ligne` (salon puis sous le
  plateau) ; appli : `app/src/ecrans/Discussion.js`. Un message fait d'un seul emoji s'envole sur l'écran.
- Appels audio / vidéo (site seulement) : `web/appel.js` (WebRTC en maillage, 2 à 4 joueurs, STUN Cloudflare/Google
  + relais TURN via `serveursAppel` → fonction Edge `thaayam-notifier` { type: 'turn', code, jeton } : Metered
  (identifiant fixe, région Global, `metered_user` / `metered_pass` dans la table privée `thaayam_config` → global.relay.metered.ca),
  puis secours public freestun.net (`RELAIS_PUBLICS` dans `web/appel.js`) ; diagnostic : { …, diagnostic: true } ;
  reconnexion automatique 3 fois), signalisation par diffusion Supabase (`canalAppel`).
  Test du relais en local : coturn + `politique: 'relay'`. Confirmation du joueur (window.confirm) avant
  d'allumer le micro / la caméra. Appli : `app/src/appel.js` (copie adaptée de web/appel.js), `app/src/rtc{,.native}.js`
  (react-native-webrtc + plugin `@config-plugins/react-native-webrtc`), écran `app/src/ecrans/Appel.js` dans Discussion.
- Notifications Android sans Expo : jeton Firebase (`getDevicePushTokenAsync`, type `fcm`, `app/src/notifs.js`) ;
  `app/app.config.js` ajoute `google-services.json` s'il existe ; la fonction thaayam-notifier envoie par FCM v1 avec le
  compte de service du secret `FCM_COMPTE_SERVICE` (ou `fcm_compte_service` dans thaayam_config). En attente de Kamal :
  projet Firebase + google-services.json + clé de compte de service.
- Animations « vivantes » : Kaapal = son grave + forte vibration + dés qui tremblent (site : classe `secoue` sur `#des` ;
  appli : `secoue` passé à `Jeu`, son `kaapal.wav`) ; pions coupés qui s'envolent vers le centre (site : `glisser(…, { envol: true })` ;
  appli : prop `envols` de `Plateau`) ; confettis quand un joueur de cet appareil (ou son équipe) gagne (site : `confettis()` ;
  appli : `src/Confettis.js`, `CoucheConfettis`) ; bouton « Lancer » qui respire quand c'est à toi (site : classe `a-toi` ;
  appli : `Pulsation` dans Jeu.js). Confettis coupés si l'appareil demande moins de mouvements.
- Google Play : `docs/play-store/` (GUIDE.md pas à pas pour Kamal, FICHE.md en 5 langues, icône 512, bannière 1024 × 500,
  captures 1080 × 1920 fr/en/ta faites depuis l'export web de l'appli). Le workflow `android.yml` joint aussi `thaayam.aab`
  (signé avec la même clé, signature de test d'Expo retirée) à chaque release. Confidentialité : `web/confidentialite.html`.
  Suppression des données : RPC `thaayam_supprimer` (tournois créés transmis à un autre participant), `supprimerMesDonnees`
  (en-ligne.js) marque le profil local `{ supprime: true }` → `social()` refuse (« Données en ligne supprimées. ») au lieu
  de recréer un profil ; bouton dans la carte « Mes amis » (site et appli) + « Recréer mon profil en ligne ».
- Hors ligne et notifications web : `web/sw.js` (liste `FICHIERS` vérifiée par un test : tout nouveau fichier de
  `web/` ou `moteur/` doit y être ajouté). Sons de l'appli : `app/assets/sons/*.wav` + `app/src/sons.js`.
- Ordinateur : `moteur/ia.js` (`choisirCoup`), niveaux `facile`, `normal`, `fort` (évaluation + un lancer d'avance),
  `expert` (`coupExpert` : notes du fort, puis les meilleurs coups départagés par des suites de partie imaginées, réglages
  `EXPERT`) ; styles `prudent` / `agressif` (`joueur.style`, poids `STYLES_ORDI`, niveaux fort et expert) ; réglage
  site `thaayam:styleOrdi`. Mesure : script de simulation expert contre fort (voir historique des commits).
- Règles validées par Kamal (par défaut) : croix 3 × 4, pions au départ dans le centre, sortie sur la case de sa
  colonne collée au centre → descente → tour anti-horaire → retour au bout du bras → remontée sur les 3 arcs du coin
  à gauche de son bras (positions non entières, `ARCS_RAYONS`) → centre (`cheminCroix`), 4 pions, dés longs 0-3, 0 + 0 = Kaapal (on passe les dés),
  premier pion sorti avec 1 seulement ; ensuite 1, 5, 6, 2 + 2 font sortir un pion sur la première case (`sortieAvecRejoue`,
  obligatoire tant qu'il reste des pions au centre, `sortieObligatoire`) ; lancers cumulés (`cumulLancers`) : on relance avec
  1, 5, 6, 2 + 2 en gardant les valeurs (`etat.reserve`), puis on les joue dans l'ordre voulu (`jouer(etat, pion, groupe, ival)`,
  historique « p2:1 ») ; Kaapal pendant les relances = tout est perdu ; pas de relance après capture ; un pion adverse bloque le passage, même sur une case protégée (`passageBloque` : on s'arrête dessus pour le couper, on ne saute pas par-dessus ; ses propres pions ne bloquent pas) ; sans capture, après un tour, le pion s'arrête au bout de son bras (indice `longueurExterieur`, valeur exacte) et y attend (`bloqueSansCapture` ; anciennes parties : il refaisait un tour) ; si le lancer n'a aucun autre coup, un pion du bout du bras repart pour un nouveau tour (debutBoucle + valeur, coup `nouveauTour`) ; capture obligatoire, empilement (groupe mangé en
  entier, groupe mangé qui rentre ensemble avec une valeur de relance). Page `web/regles.html` + écran `ReglesJeu`.

## Règles absolues
1. Ne jamais afficher ni committer une clé `sb_secret_…` (la clé publishable et l'URL sont publiques).
2. Ne jamais publier (Netlify, `main`, PR) sans l'accord explicite de Kamal. Kamal a accepté que `main` soit
   publié sur Cloudflare (https://thaayam.kamalraj-28.workers.dev, gratuit) à chaque changement validé.
3. Tout changement de règle passe par `moteur/` + un test dans `moteur/moteur.test.js` (`npm test`).

## Vérifications
- `npm test` (moteur) ; `cd app && npx expo export --platform web` (l'appli compile).
- SQL : testable en local avec Postgres 16 (rôles `anon`/`authenticated`, publication `supabase_realtime`).
- Si on modifie `supabase/thaayam.sql`, il doit rester ré-exécutable (`create or replace`, `if not exists`).
