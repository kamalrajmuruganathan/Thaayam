/**
 * Jeu en ligne via Supabase (partagé entre la page web et l'appli Expo).
 * `client` est un client créé avec createClient(url, clePublique).
 * `stockage` : { lire(cle) → Promise<string|null>, ecrire(cle, valeur) → Promise }.
 */
import { nouvellePartie } from './partie.js';

const CLE = (code) => `thaayam:${code}`;

/** Messages rapides autorisés (la même liste est vérifiée par Supabase). */
export const REACTIONS = ['👏', '😂', '😮', '😡', '🔥', '🙏',
  'Bien joué !', 'Pas de chance !', 'Vite !', 'Bravo !', 'Oh non !', 'Merci !'];
const PROFIL = 'thaayam:profil'; // { id, secret, code_ami } : profil de cet appareil (amis, classement)
const LISTE = 'thaayam:mes-parties'; // [{ code, quand }] : parties de cet appareil, la plus récente d'abord

async function lireListe(stockage) {
  try { return JSON.parse((await stockage.lire(LISTE)) || '[]'); } catch { return []; }
}

async function retenir(stockage, code) {
  const liste = (await lireListe(stockage)).filter((p) => p.code !== code);
  await stockage.ecrire(LISTE, JSON.stringify([{ code, quand: Date.now() }, ...liste].slice(0, 10)));
}

function erreurLisible(error) {
  const m = (error && error.message) || String(error);
  if (/Failed to fetch|NetworkError|Network request failed/i.test(m)) return 'Pas de connexion internet.';
  if (/function .* does not exist|Could not find the function/i.test(m))
    return "Le jeu en ligne n'est pas encore installé sur Supabase (fichier supabase/thaayam.sql).";
  return m;
}

async function rpc(client, nom, params) {
  const { data, error } = await client.rpc(nom, params);
  if (error) throw new Error(erreurLisible(error));
  return data;
}

export function creerEnLigne(client, stockage) {
  const lireBrut = async () => {
    try { return JSON.parse((await stockage.lire(PROFIL)) || 'null'); } catch { return null; }
  };
  // Après « Supprimer mes données en ligne », le profil est marqué { supprime: true } : il n'est pas recréé
  // tout seul (seulement par une action en ligne du joueur : créer une partie, recréer le profil…).
  const lireProfil = async () => { const p = await lireBrut(); return p && !p.supprime ? p : null; };
  return {
    /** Profil de cet appareil, s'il existe déjà : { id, secret, code_ami } ou null. */
    profilLocal: lireProfil,

    /** Crée le profil (ou met à jour le pseudo) et le mémorise. */
    async profil(pseudo) {
      const p = await lireProfil();
      const r = await rpc(client, 'thaayam_profil', { p_joueur: p ? p.id : null, p_secret: p ? p.secret : null, p_pseudo: pseudo });
      await stockage.ecrire(PROFIL, JSON.stringify(r));
      return r;
    },

    /** Amis, invitations reçues et classement : { profil, amis, invitations, classement }. */
    async social(pseudo) {
      const brut = await lireBrut();
      if (brut && brut.supprime) throw new Error('Données en ligne supprimées.');
      let p = await lireProfil();
      if (!p) p = await this.profil(pseudo);
      let r;
      try {
        r = await rpc(client, 'thaayam_social', { p_joueur: p.id, p_secret: p.secret });
      } catch (e) {
        if (!/Profil inconnu/.test(e.message)) throw e;
        // Données supprimées pendant cet appel : on ne recrée pas de profil
        const b = await lireBrut();
        if (b && b.supprime) throw new Error('Données en ligne supprimées.');
        await stockage.ecrire(PROFIL, 'null');
        p = await this.profil(pseudo);
        r = await rpc(client, 'thaayam_social', { p_joueur: p.id, p_secret: p.secret });
      }
      return { profil: p, ...r };
    },

    /** Supprime toutes mes données en ligne (profil, amis, résultats…) puis oublie le profil sur cet appareil. */
    async supprimerMesDonnees() {
      const p = await lireProfil();
      if (p) {
        try { await rpc(client, 'thaayam_supprimer', { p_joueur: p.id, p_secret: p.secret }); }
        catch (e) { if (!/Profil inconnu/.test(e.message)) throw e; }
      }
      await stockage.ecrire(PROFIL, JSON.stringify({ supprime: true }));
      return true;
    },

    // ------------------------------------------------------------ partager une partie terminée
    /** Enregistre une partie terminée et renvoie son code de partage (« RXXXXXX »). */
    async partager(etat, pseudo) {
      const p = await this.profilOuCreer(pseudo);
      return rpc(client, 'thaayam_partager', { p_joueur: p.id, p_secret: p.secret, p_etat: etat });
    },
    /** Partie partagée (état final, à revoir coup par coup). */
    async lirePartage(code) {
      return rpc(client, 'thaayam_partage', { p_code: code });
    },

    // ------------------------------------------------------------ tournois entre amis
    /** Profil de l'appareil (créé avec ce pseudo s'il n'existe pas encore). */
    async profilOuCreer(pseudo) {
      return (await lireProfil()) || this.profil(pseudo);
    },
    /** Crée un tournoi de 4 ou 8 joueurs ; renvoie son code (« TXXXXX »). */
    async tournoiCreer(pseudo, taille, regles) {
      const p = await this.profilOuCreer(pseudo);
      return rpc(client, 'thaayam_tournoi_creer', { p_joueur: p.id, p_secret: p.secret, p_taille: taille, p_regles: regles });
    },
    async tournoiRejoindre(pseudo, code) {
      const p = await this.profilOuCreer(pseudo);
      await rpc(client, 'thaayam_tournoi_rejoindre', { p_joueur: p.id, p_secret: p.secret, p_code: code.trim().toUpperCase() });
    },
    async tournoiDemarrer(code) {
      const p = await lireProfil();
      await rpc(client, 'thaayam_tournoi_demarrer', { p_joueur: p.id, p_secret: p.secret, p_code: code });
    },
    /** État : { code, taille, statut, createur, gagnant, joueurs: [{ pseudo, moi }], matchs: [{ tour, numero, j1, j2, gagnant, moi, partie, aJouer }] }. */
    async tournoiEtat(code) {
      const p = await lireProfil();
      if (!p) throw new Error('Tu ne fais pas partie de ce tournoi');
      return rpc(client, 'thaayam_tournoi_etat', { p_joueur: p.id, p_secret: p.secret, p_code: code });
    },
    /** Mes tournois en cours ou récents : [{ code, statut, taille, joueurs }]. */
    async mesTournois() {
      const p = await lireProfil();
      if (!p) return [];
      try { return (await rpc(client, 'thaayam_mes_tournois', { p_joueur: p.id, p_secret: p.secret })) || []; } catch { return []; }
    },
    /**
     * Partie de mon match : la rejoint si l'adversaire l'a déjà créée, sinon la crée (règles du tournoi).
     * Renvoie { code, place, jeton }.
     */
    async tournoiJouerMatch(tournoi, pseudo) {
      const p = await lireProfil();
      const match = (tournoi.matchs || []).find((m) => m.aJouer);
      if (!match) throw new Error('Pas de match à jouer');
      if (match.partie) return this.rejoindre(match.partie, pseudo);
      const r = await this.creer(tournoi.regles, pseudo);
      const partie = await rpc(client, 'thaayam_tournoi_lier', { p_joueur: p.id, p_secret: p.secret, p_code: tournoi.code, p_partie: r.code });
      if (partie && partie !== r.code) return this.rejoindre(partie, pseudo); // l'adversaire a été plus rapide
      return r;
    },

    /** Partie du jour : enregistre le résultat du premier essai (rien sans profil). */
    async noterJour(jour, gagne, lancers) {
      const p = await lireProfil();
      if (!p) return false;
      await rpc(client, 'thaayam_noter_jour', { p_joueur: p.id, p_secret: p.secret, p_jour: jour, p_gagne: gagne, p_lancers: lancers });
      return true;
    },

    /** Partie du jour : résultats de moi et de mes amis ([{ pseudo, moi, gagne, lancers }]) ; [] sans profil. */
    async classementJour(jour) {
      const p = await lireProfil();
      if (!p) return [];
      return (await rpc(client, 'thaayam_jour_classement', { p_joueur: p.id, p_secret: p.secret, p_jour: jour })) || [];
    },

    /** Classement mondial d'une saison (« AAAA-MM », vide = en cours) : { saison, actuelle, total, joueurs, moi, badges } ; null sans profil (ou données supprimées). */
    async saison(cle = '', pseudo = '') {
      // Le profil est créé avec le pseudo (pour entrer au classement), sauf si le joueur a supprimé ses données.
      const brut = await lireBrut();
      const p = brut && brut.supprime ? null : (await lireProfil()) || (pseudo ? await this.profil(pseudo) : null);
      if (!p) return null;
      return rpc(client, 'thaayam_saison', { p_joueur: p.id, p_secret: p.secret, p_saison: cle || '' });
    },

    async ajouterAmi(codeAmi) {
      const p = await lireProfil();
      if (!p) throw new Error('Profil inconnu');
      return rpc(client, 'thaayam_ajouter_ami', { p_joueur: p.id, p_secret: p.secret, p_code_ami: codeAmi.trim().toUpperCase() });
    },

    async retirerAmi(id) {
      const p = await lireProfil();
      if (!p) throw new Error('Profil inconnu');
      await rpc(client, 'thaayam_retirer_ami', { p_joueur: p.id, p_secret: p.secret, p_ami: id });
    },

    /** Invite un ami dans la partie `code` (en attente). */
    async inviter(id, code) {
      const p = await lireProfil();
      if (!p) throw new Error('Profil inconnu');
      await rpc(client, 'thaayam_inviter', { p_joueur: p.id, p_secret: p.secret, p_ami: id, p_code: code });
    },

    /** Relie ma place dans la partie à mon profil (classement, notifications). Sans effet si pas de profil. */
    async lier(code, jeton) {
      const p = await lireProfil();
      if (!p) return;
      try {
        await rpc(client, 'thaayam_lier', { p_code: code, p_jeton: jeton, p_joueur: p.id, p_secret: p.secret });
      } catch { /* serveur pas encore mis à jour : le jeu continue sans classement */ }
    },

    /** Abonne cet appareil aux notifications (abonnement null = désabonner). type : 'web' ou 'expo'. */
    async abonner(appareil, type, abonnement, langue) {
      const p = await lireProfil();
      if (!p) throw new Error('Profil inconnu');
      await rpc(client, 'thaayam_abonner', { p_joueur: p.id, p_secret: p.secret, p_appareil: appareil, p_type: type,
        p_abonnement: abonnement, p_langue: langue });
    },

    /** Clé publique des notifications web, ou null si la fonction Edge « thaayam-notifier » n'est pas installée. */
    async cleNotifs() {
      const cle = await rpc(client, 'thaayam_cle_notifs', {});
      if (cle) return cle;
      try {
        // Premier abonnement : la fonction Edge crée les clés et renvoie la clé publique.
        const { data } = await client.functions.invoke('thaayam-notifier', { method: 'GET' });
        return (data && data.cle) || null;
      } catch {
        return null;
      }
    },

    /** Crée le profil si besoin, puis relie la place. Ne fait jamais échouer la partie. */
    async lierAvecProfil(code, jeton, nom) {
      try {
        if (!(await lireProfil()) && nom) await this.profil(nom);
        await this.lier(code, jeton);
      } catch { /* ignoré */ }
    },

    /** Crée la partie et mémorise le jeton sur l'appareil. */
    async creer(regles, nom) {
      const r = await rpc(client, 'thaayam_creer', { p_regles: regles, p_nom: nom });
      await stockage.ecrire(CLE(r.code), JSON.stringify({ place: r.place, jeton: r.jeton }));
      await retenir(stockage, r.code);
      await this.lierAvecProfil(r.code, r.jeton, nom);
      return r;
    },

    async rejoindre(code, nom) {
      const c = code.trim().toUpperCase();
      const deja = await this.maPlace(c);
      if (deja) return { code: c, ...deja };
      const r = await rpc(client, 'thaayam_rejoindre', { p_code: c, p_nom: nom });
      await stockage.ecrire(CLE(r.code), JSON.stringify({ place: r.place, jeton: r.jeton }));
      await retenir(stockage, r.code);
      await this.lierAvecProfil(r.code, r.jeton, nom);
      return r;
    },

    /** { place, jeton } si cet appareil participe déjà à la partie. */
    async maPlace(code) {
      try {
        const v = await stockage.lire(CLE(code));
        return v ? JSON.parse(v) : null;
      } catch {
        return null;
      }
    },

    /**
     * Parties en ligne de cet appareil encore en attente ou en cours :
     * [{ code, place, jeton, statut, joueurs, aMoi }] (aMoi : c'est à moi de jouer).
     * Les parties terminées ou effacées sont oubliées.
     */
    async mesParties() {
      const liste = await lireListe(stockage);
      if (!liste.length) return [];
      const codes = liste.map((p) => p.code);
      const { data, error } = await client.from('thaayam_parties').select('code, statut, joueurs, etat').in('code', codes);
      if (error) throw new Error(erreurLisible(error));
      const res = [];
      for (const { code } of liste) {
        const p = (data || []).find((x) => x.code === code);
        const moi = await this.maPlace(code);
        if (!p || p.statut === 'finie' || !moi) continue;
        res.push({ code, place: moi.place, jeton: moi.jeton, statut: p.statut, joueurs: p.joueurs,
          aMoi: p.statut === 'en_cours' && p.etat && p.etat.tour === moi.place });
      }
      const gardes = liste.filter((x) => res.some((r) => r.code === x.code));
      if (gardes.length !== liste.length) await stockage.ecrire(LISTE, JSON.stringify(gardes));
      return res;
    },

    async lire(code) {
      const { data, error } = await client.from('thaayam_parties').select('*').eq('code', code).maybeSingle();
      if (error) throw new Error(erreurLisible(error));
      if (!data) throw new Error('Partie introuvable.');
      return data;
    },

    /** Le créateur lance la partie avec les joueurs inscrits. */
    async demarrer(partie, jeton) {
      const etat = nouvellePartie(partie.regles, partie.joueurs);
      await rpc(client, 'thaayam_demarrer', { p_code: partie.code, p_jeton: jeton, p_etat: etat });
    },

    /**
     * Revanche d'une partie terminée : même joueurs, mêmes places, mêmes règles.
     * Renvoie le code de la nouvelle partie (la même pour tous les joueurs).
     */
    async revanche(code, jeton) {
      const moi = await this.maPlace(code);
      const nouveau = await rpc(client, 'thaayam_revanche', { p_code: code, p_jeton: jeton });
      if (moi) await stockage.ecrire(CLE(nouveau), JSON.stringify(moi));
      await retenir(stockage, nouveau);
      return nouveau;
    },

    /** Discussion : les 200 derniers messages de la partie [{ id, place, texte, cree_le }]. */
    async messages(code) {
      const { data, error } = await client.from('thaayam_messages').select('id, place, texte, cree_le')
        .eq('code', code).order('id', { ascending: true }).limit(200);
      if (error) throw new Error(erreurLisible(error));
      return data || [];
    },

    /** Discussion : écrire un message (texte libre ou emoji). */
    async ecrire(code, jeton, texte) {
      return rpc(client, 'thaayam_ecrire', { p_code: code, p_jeton: jeton, p_texte: texte });
    },

    /** Discussion : surMessage(message) à chaque nouveau message. Renvoie une fonction d'arrêt. */
    suivreMessages(code, surMessage) {
      const canal = client
        .channel(`thaayam-messages-${code}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thaayam_messages', filter: `code=eq.${code}` },
          (p) => surMessage(p.new))
        .subscribe();
      return () => client.removeChannel(canal);
    },

    /**
     * Appels audio / vidéo : serveurs pour relier les téléphones, dont le relais TURN (Cloudflare) qui fait
     * passer l'appel même quand la connexion directe est bloquée (réseau mobile, box, wifi d'entreprise).
     * Renvoie une liste vide si le relais n'est pas installé.
     */
    async serveursAppel(code, jeton) {
      try {
        const { data } = await client.functions.invoke('thaayam-notifier', { body: { type: 'turn', code, jeton } });
        return (data && Array.isArray(data.iceServers)) ? data.iceServers : [];
      } catch {
        return [];
      }
    },

    /**
     * Appels audio / vidéo : canal de signalisation (WebRTC) entre les joueurs de la partie.
     * surSignal(message) reçoit les messages des autres ; renvoie { envoyer(message), arreter() }.
     */
    canalAppel(code, surSignal) {
      const canal = client.channel(`thaayam-appel-${code}`, { config: { broadcast: { self: false } } });
      canal.on('broadcast', { event: 'signal' }, (p) => surSignal(p.payload)).subscribe();
      return {
        envoyer: (message) => canal.send({ type: 'broadcast', event: 'signal', payload: message }),
        arreter: () => client.removeChannel(canal),
      };
    },

    /** Envoie un message rapide (un de REACTIONS) aux autres joueurs. */
    async reagir(code, jeton, texte) {
      await rpc(client, 'thaayam_reagir', { p_code: code, p_jeton: jeton, p_texte: texte });
    },

    /** Envoie le nouvel état ; échoue si quelqu'un a joué entre-temps. */
    async envoyer(code, jeton, version, etat) {
      return rpc(client, 'thaayam_jouer', { p_code: code, p_jeton: jeton, p_version: version, p_etat: etat });
    },

    /** Appelle surChangement(partie) à chaque modification. Renvoie une fonction d'arrêt. */
    suivre(code, surChangement) {
      const canal = client
        .channel(`thaayam-${code}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'thaayam_parties', filter: `code=eq.${code}` },
          (p) => surChangement(p.new)
        )
        .subscribe();
      // Filet de sécurité si le temps réel décroche (réseau mobile).
      const minuteur = setInterval(() => {
        this.lire(code).then(surChangement).catch(() => {});
      }, 8000);
      return () => {
        clearInterval(minuteur);
        client.removeChannel(canal);
      };
    },
  };
}
