import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bouton, Carte, Texte, useCouleurs, useT } from '../ui';
import Jeu from './Jeu';
import { stockage } from '../enLigne';
import { sons } from '../sons';
import { LECONS, NB_LECONS, departLecon, lancerTutoriel, etatLecon, normaliserTutoriel, noterLecon, prochaineLecon,
  CLE_STOCKAGE } from '../../../moteur/tutoriel.js';
import { traduireNom } from '../../../moteur/i18n.js';

/** Leçons réussies, gardées sur l'appareil. */
async function lireTutoriel() {
  try { return normaliserTutoriel(JSON.parse((await stockage.lire(CLE_STOCKAGE)) || 'null')); } catch { return normaliserTutoriel(null); }
}

/** Carte de l'accueil : « Apprendre à jouer ». */
export function CarteTutoriel({ surOuvrir }) {
  const t = useT();
  const [tu, setTu] = useState(() => normaliserTutoriel(null));
  useEffect(() => {
    let actif = true;
    lireTutoriel().then((x) => actif && setTu(x));
    return () => { actif = false; };
  }, []);
  const n = prochaineLecon(tu);
  return (
    <Carte titre={t('tuTitre')}>
      <Texte attenue style={{ fontSize: 13 }}>{t('tuIntro')}</Texte>
      <Texte style={{ fontWeight: '700' }}>{t('tuFaites', { n: tu.faites.length, t: NB_LECONS })}</Texte>
      <Bouton principal={n !== null} titre={n !== null && tu.faites.length ? t('tuContinuer', { n: n + 1 }) : t('tuCommencer')}
        onPress={() => surOuvrir(n === null ? 0 : n)} />
    </Carte>
  );
}

/** Une leçon du tutoriel (le joueur joue seul, dés imposés). */
export default function Tutoriel({ depart = 0, pseudo, surRetour, surReglesJeu }) {
  const c = useCouleurs();
  const t = useT();
  const [lecon, setLecon] = useState(depart);
  const [etat, setEtat] = useState(() => departLecon(depart, pseudo || traduireNom('Rouge', t)));
  const statut = etatLecon(etat);

  const ouvrir = (n) => { setLecon(n); setEtat(departLecon(n, pseudo || traduireNom('Rouge', t))); };

  async function agir(nouvelEtat) {
    if (nouvelEtat.dernierLancer && nouvelEtat.dernierLancer !== etat.dernierLancer) sons.des();
    const st = etatLecon(nouvelEtat);
    if (nouvelEtat.joueurs[0].captures > etat.joueurs[0].captures) sons.capture();
    else if (st === 'reussi') sons.arrivee();
    setEtat(nouvelEtat);
    if (st === 'reussi') {
      try { await stockage.ecrire(CLE_STOCKAGE, JSON.stringify(noterLecon(await lireTutoriel(), lecon))); } catch { /* stockage indisponible */ }
    }
  }

  const l = LECONS[lecon];
  const dernier = lecon + 1 >= NB_LECONS;
  const fin = statut === 'reussi' ? `✅ ${t(`${l.cle}Fin`)}${dernier ? ` ${t('tuFini')}` : ''}`
    : statut === 'rate' ? `❌ ${t('tuRate')}` : `👉 ${t(`${l.cle}But`)}`;
  const couleurBord = statut === 'reussi' ? '#2ecc71' : statut === 'rate' ? '#e67e22' : c.accent;

  const enTete = (
    <View style={{ borderWidth: 2, borderColor: couleurBord, borderRadius: 14, padding: 12, gap: 8, backgroundColor: c.surface }}>
      <Texte style={{ fontWeight: '800', color: c.accent }}>{t('tuLecon', { n: lecon + 1, t: NB_LECONS })} · {t(`${l.cle}Titre`)}</Texte>
      <Texte style={{ lineHeight: 21 }}>{t(`${l.cle}Texte`)}</Texte>
      <Texte style={{ fontWeight: '700', lineHeight: 21 }}>{fin}</Texte>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1 }}><Bouton titre={t('tuRecommencer')} onPress={() => ouvrir(lecon)} /></View>
        {statut === 'reussi' ? (
          <View style={{ flex: 1 }}>
            <Bouton principal titre={dernier ? t('retour') : t('tuSuivante')} onPress={() => (dernier ? surRetour() : ouvrir(lecon + 1))} />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <Jeu etat={etat} moi={0} occupe={false} bloque={statut !== 'en_cours'} message="" surAction={agir} surQuitter={surRetour}
      surReglesJeu={surReglesJeu} enTete={enTete} lancerImpose={lancerTutoriel} />
  );
}
