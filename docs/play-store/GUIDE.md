# Publier Thaayam sur Google Play : guide pas à pas

Tout est prêt dans le dépôt :

- **Fichier de l'appli** : `thaayam.aab`, joint à chaque version de « Releases » (onglet Releases du dépôt GitHub,
  dernière version `android-N`). Il est signé avec la clé de l'appli (la même que l'APK) : sur Google Play, c'est la
  **clé d'importation** ; Google signe ensuite l'appli avec sa propre clé (« signature d'application par Google Play »).
- **Textes de la fiche** en 5 langues : `docs/play-store/FICHE.md`.
- **Images** : `docs/play-store/icone-512.png`, `banniere-1024x500.png`, `captures/fr|en|ta/*.png` (1080 × 1920).
- **Règles de confidentialité** : https://thaayam.kamalraj-28.workers.dev/confidentialite.html
- **Suppression des données** : bouton « Supprimer mes données en ligne » (carte « Mes amis » de l'accueil, site et appli).

Le nom technique de l'appli est `com.kamal.thaayam` : il ne pourra plus jamais changer sur Google Play.

---

## Étape 1 : créer le compte développeur (une seule fois)

1. Va sur https://play.google.com/console et connecte-toi avec ton compte Google.
2. Choisis un compte **personnel** (« Pour vous-même »).
3. Paie les frais d'inscription : **25 $, une seule fois** (carte bancaire obligatoire pour ce paiement à Google).
4. Vérifie ton identité (pièce d'identité) et ton numéro de téléphone. Ça peut prendre quelques jours.
5. Choisis l'adresse e-mail de contact : elle sera **visible par tous** sur la fiche de l'appli.

## Étape 2 : créer l'appli

1. Play Console → **Créer une application**.
2. Nom : `Thaayam : jeu tamoul` · Langue par défaut : Français · Type : **Jeu** · **Gratuit**.
3. Coche les déclarations (règles du programme, lois américaines sur l'exportation) → Créer.

## Étape 3 : la fiche du Play Store

Play Console → Développer la présence sur le Play Store → **Fiche principale du Play Store** :

1. Copie le nom, la description courte et la description complète depuis `FICHE.md` (partie Français).
2. Icône : `icone-512.png`. Image de présentation : `banniere-1024x500.png`.
3. Captures d'écran pour téléphone : les 5 images de `captures/fr`.
4. Ajoute les traductions : bouton **Gérer les traductions → Ajouter vos propres traductions** → anglais (en-US),
   tamoul (ta-IN), hindi (hi-IN), cingalais (si-LK). Pour chacune, copie la partie de `FICHE.md` dans cette langue.
   Captures : `captures/en` pour l'anglais, le hindi et le cingalais ; `captures/ta` pour le tamoul.
5. Catégorie : **Jeux → Société**. Coordonnées : ton e-mail, site https://thaayam.kamalraj-28.workers.dev

## Étape 4 : « Contenu de l'application » (Règles → Contenu de l'application)

| Question | Réponse |
|---|---|
| Règles de confidentialité | https://thaayam.kamalraj-28.workers.dev/confidentialite.html |
| Accès à l'appli | Toutes les fonctionnalités sont disponibles sans accès spécial |
| Annonces | Non, mon appli ne contient pas d'annonces |
| Classification du contenu | Questionnaire IARC, voir ci-dessous |
| Public cible | **13 ans et plus** (conseillé : l'appli a une discussion entre joueurs ; choisir des enfants ajoute des obligations de la règle « Familles ») |
| Appli d'actualités | Non |
| Applis gouvernementales / financières / santé | Non |
| Sécurité des données | Voir ci-dessous |

### Questionnaire de classification (IARC)

- Catégorie : **Jeu**.
- Violence, peur, sexualité, langage grossier, drogues, jeux d'argent : **Non** partout (couper un pion n'est pas de la violence).
- Les utilisateurs peuvent-ils interagir ou échanger du contenu ? **Oui** (discussion pendant une partie entre amis, appels).
- Partage de la position : **Non**. Achats numériques : **Non**.

### Sécurité des données (formulaire « Data safety »)

1. L'appli collecte-t-elle ou partage-t-elle des données ? **Oui**.
2. Toutes les données sont-elles chiffrées lors du transfert ? **Oui**.
3. Les utilisateurs peuvent-ils demander la suppression de leurs données ? **Oui** (lien :
   https://thaayam.kamalraj-28.workers.dev/confidentialite.html, rubrique « Supprimer tes données »).
4. Données à cocher (toutes : **collectées**, **non partagées**, **facultatives**, finalité **Fonctionnement de l'appli**) :
   - Informations personnelles → **Nom** (le pseudo choisi).
   - Messages → **Autres messages dans l'appli** (discussion pendant les parties).
   - Activité dans l'appli → **Autres actions** (coups joués, résultats, classement).
   - Appareil ou autres identifiants → **Appareil ou autres identifiants** (identifiant tiré au hasard, adresse de notifications).
   - Audio → **Enregistrements vocaux ou sonores** et Photos et vidéos → **Vidéos** : seulement pendant un appel accepté,
     cocher **« traité de façon éphémère »** (rien n'est enregistré).
5. Ne pas cocher : position, contacts, e-mail, téléphone, paiement, santé, fichiers, historique de navigation.

## Étape 5 : test fermé (obligatoire pour un nouveau compte personnel)

Google exige un **test fermé avec au moins 12 testeurs inscrits pendant 14 jours de suite** avant de pouvoir publier pour tout le monde.

1. Tester → **Tests fermés** → Créer un canal (ou utiliser « Alpha »).
2. Testeurs : crée une liste avec les adresses Gmail d'au moins 12 personnes (famille, amis).
3. **Créer une version** → importe `thaayam.aab` (à télécharger dans Releases sur GitHub) → nom de version : laisse
   celui proposé → Notes : « Première version de test » → Enregistrer → Vérifier → **Lancer le déploiement**.
4. Envoie aux testeurs le **lien d'inscription** (page du canal de test) : chacun doit cliquer « Devenir testeur »
   puis installer l'appli depuis le Play Store, et la garder 14 jours.
5. Après 14 jours : Tableau de bord → **Demander l'accès à la production** (quelques questions sur le test), puis
   Production → Créer une version → même `thaayam.aab` (ou un plus récent) → Lancer le déploiement.
   L'examen par Google prend en général quelques jours.

## Mettre à jour l'appli plus tard

1. Sur GitHub : Actions → « Appli Android » → Run workflow (ou demande-le à Claude).
2. Une nouvelle version `android-N` apparaît dans Releases, avec `thaayam.apk` et `thaayam.aab`.
3. Play Console → Production (ou le test) → Créer une version → importe le nouveau `thaayam.aab`.
   Le numéro de version augmente tout seul à chaque construction.

**Ne jamais perdre** le secret GitHub `ANDROID_MOT_DE_PASSE` : sans lui, impossible de signer une mise à jour
(il faudrait demander à Google de changer la clé d'importation).
