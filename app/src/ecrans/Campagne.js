import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bouton, Carte, Texte, useT } from '../ui';
import { stockage } from '../enLigne';
import { etatCampagne, texteEtoiles } from '../../../moteur/campagne.js';

/** Progression du mode histoire gardée sur l'appareil. */
export async function lireCampagne() {
  try { return JSON.parse((await stockage.lire('thaayam:campagne')) || 'null') || {}; } catch { return {}; }
}

function useCampagne() {
  const [v, setV] = useState(() => etatCampagne({}));
  useEffect(() => {
    let actif = true;
    lireCampagne().then((c) => actif && setV(etatCampagne(c)));
    return () => { actif = false; };
  }, []);
  return v;
}

/** Carte de l'accueil. */
export function CarteCampagne({ surOuvrir }) {
  const t = useT();
  const v = useCampagne();
  return (
    <Carte titre={t('cpTitre')}>
      <Texte attenue style={{ fontSize: 13 }}>{t('cpAide')}</Texte>
      <Texte style={{ fontWeight: '700' }}>{t('cpTotal', { n: v.total, max: v.max })}</Texte>
      <Bouton principal titre={t('cpVoir')} onPress={surOuvrir} />
    </Carte>
  );
}

/** Liste des chapitres. */
export default function Campagne({ surRetour, surJouer }) {
  const t = useT();
  const v = useCampagne();
  return (
    <>
      <Bouton titre={t('retour')} onPress={surRetour} />
      <Texte style={{ fontSize: 22, fontWeight: '800' }}>{t('cpTitre')}</Texte>
      <Texte style={{ fontWeight: '700' }}>{t('cpTotal', { n: v.total, max: v.max })}</Texte>
      <Texte attenue style={{ fontSize: 13 }}>{t('cpEtoilesAide')}</Texte>
      {v.liste.map((ch, i) => (
        <View key={ch.cle} style={{ opacity: ch.ouvert ? 1 : 0.55 }}>
          <Carte>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Texte style={{ fontSize: 32 }}>{ch.ouvert ? ch.icone : '🔒'}</Texte>
              <View style={{ flex: 1 }}>
                <Texte attenue style={{ fontSize: 12 }}>{t('cpChapitre', { n: i + 1 })}</Texte>
                <Texte style={{ fontWeight: '800' }}>{t(`${ch.cle}Nom`)}</Texte>
              </View>
              <Texte style={{ color: '#f5c542', fontSize: 20, letterSpacing: 2 }}>{texteEtoiles(ch.etoiles)}</Texte>
            </View>
            <Texte style={{ fontSize: 14 }}>{ch.ouvert ? t(`${ch.cle}Intro`) : t('cpVerrou')}</Texte>
            {ch.ouvert ? <Bouton principal={!ch.etoiles} titre={t('cpJouer')} onPress={() => surJouer(ch.cle)} /> : null}
          </Carte>
        </View>
      ))}
    </>
  );
}
