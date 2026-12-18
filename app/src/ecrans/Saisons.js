import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bouton, Carte, Texte, useT, useCouleurs } from '../ui';
import { enLigne } from '../enLigne';
import { saisonDe, saisonVoisine, partiesSaison, joursRestants, badgeSaison, normaliserSaison, SAISON_DEBUT } from '../../../moteur/saisons.js';

const MEDAILLES = ['🥇', '🥈', '🥉'];

/** Lit le classement d'une saison ; avec un pseudo, crée le profil en ligne s'il n'existe pas. */
async function lireSaison(cle, pseudo) {
  const brut = await enLigne.saison(cle, pseudo || '');
  return brut ? normaliserSaison(brut, cle || saisonDe()) : null;
}

function useTextesSaison() {
  const t = useT();
  const nom = (cle) => t('saNom', partiesSaison(cle));
  const badge = (b) => { const x = badgeSaison(b.rang); return x ? `${x.emoji} ${t(x.cle)} · ${nom(b.saison)}` : ''; };
  return { t, nom, badge };
}

/** Carte de l'accueil : saison en cours, ma place (sans créer de profil). */
export function CarteSaison({ surOuvrir, pseudo }) {
  const { t, nom, badge } = useTextesSaison();
  const [resume, setResume] = useState('');
  useEffect(() => {
    let actif = true;
    if (pseudo) {
      lireSaison('', '').then((s) => {
        if (!actif || !s) return;
        const b = s.badges[0] ? ` · ${badge(s.badges[0])}` : '';
        setResume((s.moi ? t('saMoi', { r: s.moi.rang, t: s.total, p: s.moi.points }) : t('saPasEncore')) + b);
      }).catch(() => {});
    }
    return () => { actif = false; };
  }, [pseudo, t]);
  return (
    <Carte titre={t('saTitre')}>
      <Texte attenue style={{ fontSize: 13 }}>{`${nom(saisonDe())} · ${t('saJours', { n: joursRestants() })}`}</Texte>
      {resume ? <Texte style={{ fontWeight: '700' }}>{resume}</Texte> : null}
      <Bouton titre={t('saVoir')} onPress={surOuvrir} />
    </Carte>
  );
}

/** Écran du classement mondial (50 premiers, ma place, saisons précédentes, mes badges). */
export default function Saisons({ surRetour, pseudo }) {
  const { t, nom, badge } = useTextesSaison();
  const c = useCouleurs();
  const [cle, setCle] = useState(saisonDe());
  const [etat, setEtat] = useState({ charge: true });

  const charger = useCallback(async (k) => {
    setEtat({ charge: true });
    try {
      const s = await lireSaison(k, pseudo);
      setEtat({ s, vide: !s });
    } catch { setEtat({ erreur: true }); }
  }, [pseudo]);
  useEffect(() => { charger(cle); }, [cle, charger]);

  const actuelle = cle === saisonDe();
  const s = etat.s;
  const ligne = (x, moiPseudo) => (
    <View key={`${x.rang}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 10, borderWidth: 1,
      borderColor: x.moi ? c.accent : c.trait }}>
      <Texte style={{ fontSize: 22, minWidth: 30, textAlign: 'center', fontWeight: '800' }}>{MEDAILLES[x.rang - 1] || `${x.rang}.`}</Texte>
      <View style={{ flex: 1 }}>
        <Texte style={{ fontWeight: '700' }}>{(moiPseudo || x.pseudo) + (x.moi ? t('toi') : '')}</Texte>
        <Texte attenue style={{ fontSize: 13 }}>{t('saPoints', { p: x.points, v: x.victoires })}</Texte>
      </View>
    </View>
  );
  let texteMoi = '';
  if (etat.erreur) texteMoi = t('saHorsLigne');
  else if (etat.vide) texteMoi = pseudo ? t('saSupprime') : t('errPseudo');
  else if (s) texteMoi = s.moi ? t('saMoi', { r: s.moi.rang, t: s.total, p: s.moi.points }) : t('saPasEncore');

  return (
    <>
      <Bouton titre={t('retour')} onPress={surRetour} />
      <Texte style={{ fontSize: 22, fontWeight: '800' }}>{t('saTitre')}</Texte>
      <Carte>
        <Texte style={{ fontWeight: '800' }}>{nom(cle)} <Texte attenue style={{ fontSize: 13 }}>{actuelle ? t('saJours', { n: joursRestants() }) : t('saTerminee')}</Texte></Texte>
        <Texte attenue style={{ fontSize: 13 }}>{t('saAide')}</Texte>
        {texteMoi ? <Texte style={{ fontWeight: '700' }}>{texteMoi}</Texte> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Bouton titre={t('saPrecedente')} desactive={cle <= SAISON_DEBUT} onPress={() => setCle(saisonVoisine(cle, -1))} /></View>
          <View style={{ flex: 1 }}><Bouton titre={t('saSuivante')} desactive={actuelle} onPress={() => setCle(saisonVoisine(cle, 1))} /></View>
        </View>
      </Carte>
      {s && s.badges.length ? (
        <Carte>
          <Texte attenue style={{ fontSize: 13 }}>{t('saBadges')}</Texte>
          {s.badges.map((b) => <Texte key={b.saison} style={{ fontWeight: '700' }}>{badge(b)}</Texte>)}
        </Carte>
      ) : null}
      {s ? (
        <View style={{ gap: 8 }}>
          {s.joueurs.length ? s.joueurs.map((x) => ligne(x)) : <Texte attenue>{t('saVide')}</Texte>}
          {s.moi && !s.joueurs.some((x) => x.moi) ? ligne({ ...s.moi, moi: true }, pseudo) : null}
        </View>
      ) : null}
      <Texte attenue style={{ fontSize: 13 }}>{t('saPublic')}</Texte>
    </>
  );
}
