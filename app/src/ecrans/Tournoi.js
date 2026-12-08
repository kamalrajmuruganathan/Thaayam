import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bouton, Carte, Champ, Texte, useCouleurs, useT } from '../ui';
import { enLigne } from '../enLigne';
import { traduireErreur } from '../../../moteur/i18n.js';
import { avecReglesFixes } from '../../../moteur/regles.js';

/** Nom d'un tour d'après le nombre de tours qui restent (Finale, Demi-finales, Quarts de finale). */
const nomTour = (t, taille, tour) => {
  const restants = Math.log2(taille) - tour + 1;
  return restants === 1 ? t('trFinale') : restants === 2 ? t('trDemi') : t('trQuarts');
};
const etatTournoi = (t, statut) => t(statut === 'inscription' ? 'trEtatInscription' : statut === 'fini' ? 'trEtatFini' : 'trEtatEnCours');

/** Carte de l'accueil : créer, rejoindre, mes tournois. */
export function CarteTournoi({ pseudo, regles, surOuvrir }) {
  const t = useT();
  const [code, setCode] = useState('');
  const [liste, setListe] = useState([]);
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    let actif = true;
    enLigne.mesTournois().then((l) => actif && setListe(l)).catch(() => {});
    return () => { actif = false; };
  }, []);

  const faire = async (action) => {
    if (!pseudo) return setMessage(t('trProfil'));
    setMessage(''); setOccupe(true);
    try { surOuvrir(await action()); } catch (e) { setMessage(traduireErreur(e.message, t)); } finally { setOccupe(false); }
  };
  const creer = (taille) => faire(() => enLigne.tournoiCreer(pseudo, taille, avecReglesFixes(regles)));
  const rejoindre = () => faire(async () => {
    const c2 = code.trim().toUpperCase();
    await enLigne.tournoiRejoindre(pseudo, c2);
    return c2;
  });

  return (
    <Carte titre={t('trTitre')}>
      <Texte attenue style={{ fontSize: 13 }}>{t('trAide')}</Texte>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Bouton principal titre={t('trCreer4')} desactive={occupe} onPress={() => creer(4)} /></View>
        <View style={{ flex: 1 }}><Bouton titre={t('trCreer8')} desactive={occupe} onPress={() => creer(8)} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Champ value={code} onChangeText={(x) => setCode(x.toUpperCase())} maxLength={6} placeholder={t('trCodePh')}
            autoCapitalize="characters" style={{ letterSpacing: 3, fontWeight: '700' }} />
        </View>
        <Bouton titre={occupe ? '…' : t('trRejoindre')} desactive={occupe} onPress={rejoindre} />
      </View>
      {liste.length ? <Texte attenue style={{ fontSize: 13 }}>{t('trMes')}</Texte> : null}
      {liste.map((x) => (
        <Bouton key={x.code} titre={`${x.code} · ${etatTournoi(t, x.statut)} · ${x.joueurs}/${x.taille}`} onPress={() => surOuvrir(x.code)} />
      ))}
      {message ? <Texte erreur>{message}</Texte> : null}
    </Carte>
  );
}

/** Écran d'un tournoi : joueurs, tableau, « Jouer mon match ». */
export default function Tournoi({ code, pseudo, surRetour, surJouer }) {
  const c = useCouleurs();
  const t = useT();
  const [x, setX] = useState(null);
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);

  const charger = useCallback(async () => {
    try { setX(await enLigne.tournoiEtat(code)); } catch (e) { setMessage(traduireErreur(e.message, t)); }
  }, [code, t]);

  useEffect(() => {
    charger();
    const minuteur = setInterval(charger, 10000);
    return () => clearInterval(minuteur);
  }, [charger]);

  const agir = async (action) => {
    setMessage(''); setOccupe(true);
    try { await action(); } catch (e) { setMessage(traduireErreur(e.message, t)); } finally { setOccupe(false); }
  };

  if (!x) {
    return (
      <>
        <Bouton titre={t('retour')} onPress={surRetour} />
        <Texte attenue>{message || '…'}</Texte>
      </>
    );
  }
  const aJouer = x.matchs.find((m) => m.aJouer);
  const tours = [...new Set(x.matchs.map((m) => m.tour))];
  return (
    <>
      <Bouton titre={t('retour')} onPress={surRetour} />
      <Carte titre={t('trTitre')}>
        <Texte selectable>{t('trCode', { code: x.code })}</Texte>
        {x.gagnant ? <Texte style={{ fontWeight: '800', fontSize: 18 }}>{t('trGagnant', { nom: x.gagnant })}</Texte> : null}
        {x.statut === 'en_cours' && aJouer ? (
          <Bouton principal titre={t('trJouer')} desactive={occupe}
            onPress={() => agir(async () => surJouer(await enLigne.tournoiJouerMatch(x, pseudo)))} />
        ) : null}
        {x.statut === 'inscription' && x.createur ? (
          <Bouton principal titre={t('trDemarrer')} desactive={occupe || x.joueurs.length !== x.taille}
            onPress={() => agir(async () => { await enLigne.tournoiDemarrer(x.code); await charger(); })} />
        ) : null}
        <Bouton titre={t('trActualiser')} desactive={occupe} onPress={() => agir(charger)} />
        {x.statut === 'inscription' ? (
          <Texte attenue style={{ fontSize: 13 }}>{t('trAttente')} {x.createur ? '' : t('trAttenteCreateur')}</Texte>
        ) : null}
        {message ? <Texte erreur>{message}</Texte> : null}
      </Carte>
      <Carte titre={t('trJoueurs', { n: x.joueurs.length, t: x.taille })}>
        {x.joueurs.map((j) => (
          <Texte key={j.pseudo} style={{ fontWeight: j.moi ? '800' : '400' }}>• {j.pseudo}{j.moi ? t('toi') : ''}</Texte>
        ))}
      </Carte>
      {tours.map((tour) => (
        <Carte key={tour} titre={nomTour(t, x.taille, tour)}>
          {x.matchs.filter((m) => m.tour === tour).map((m) => (
            <Texte key={`${m.tour}-${m.numero}`} style={{ fontWeight: m.moi ? '800' : '400' }}>
              <Texte style={{ color: m.gagnant && m.gagnant === m.j1 ? '#2ecc71' : c.texte }}>{m.j1 || '?'}</Texte>
              {' – '}
              <Texte style={{ color: m.gagnant && m.gagnant === m.j2 ? '#2ecc71' : c.texte }}>{m.j2 || '?'}</Texte>
              <Texte attenue style={{ fontSize: 13 }}>{m.gagnant ? ` · 🏆 ${m.gagnant}` : ` · ${t('trAJouer')}`}</Texte>
            </Texte>
          ))}
        </Carte>
      ))}
    </>
  );
}
